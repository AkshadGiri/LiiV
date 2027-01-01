import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import type { ActivityRecord } from '../activities/activity.records';
import {
  DEFAULT_OAUTH_ENDPOINTS,
  type IntegrationOAuthProviderId,
  OAUTH_ENDPOINTS,
  type OAuthClient,
  type OAuthEndpoints,
} from '../auth/oauth/oauth.providers';
import {
  BACKFILL_DAYS,
  type Batch,
  type ConnectedAccount,
  type Credentials,
  DAY_MS,
  type FetchContext,
  type IntegrationAdapter,
  MissingScopeError,
} from './integration.adapter';
import { ProviderRejectedError, ReauthRequiredError, requestProvider } from './provider-client';

/** Minimal read-only GitLab scope required to read user profile, repos, commits, MRs, and issues. */
const GITLAB_SCOPE = 'read_api';
/** Look back slightly before cursor so force-pushes/late updates are caught cleanly. */
const OVERLAP_DAYS = 7;

const tokenSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().optional(),
  expires_in: z.coerce.number().optional(),
  scope: z.string().default(''),
});

const userSchema = z.object({
  id: z.number(),
  username: z.string(),
  name: z.string().nullish(),
  email: z.string().nullish(),
  public_email: z.string().nullish(),
});

const mergeRequestSchema = z.object({
  id: z.number(),
  iid: z.number(),
  title: z.string(),
  state: z.string(),
  web_url: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
  references: z.object({ full: z.string().optional() }).optional(),
});

const issueSchema = z.object({
  id: z.number(),
  iid: z.number(),
  title: z.string(),
  state: z.string(),
  web_url: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
  references: z.object({ full: z.string().optional() }).optional(),
});

const projectSchema = z.object({
  id: z.number(),
  path_with_namespace: z.string(),
  last_activity_at: z.string().nullish(),
  forked_from_project: z.object({ id: z.number() }).nullish(),
});

const commitSchema = z.object({
  id: z.string(),
  title: z.string(),
  authored_date: z.string(),
  author_name: z.string().optional(),
  author_email: z.string().optional(),
  web_url: z.string().nullish(),
  stats: z
    .object({ additions: z.number().optional(), deletions: z.number().optional() })
    .optional(),
});

export type GitLabMergeRequest = z.infer<typeof mergeRequestSchema>;
export type GitLabIssue = z.infer<typeof issueSchema>;
export type GitLabCommit = z.infer<typeof commitSchema>;

/** Reads commits, merge requests, and issues from GitLab.com. */
@Injectable()
export class GitLabAdapter implements IntegrationAdapter {
  readonly id = 'gitlab';
  readonly name = 'GitLab';
  readonly category = 'CODING';
  readonly oauthProvider = 'gitlab' as const;
  private readonly endpoints: OAuthEndpoints;

  constructor(
    @Inject(OAUTH_ENDPOINTS) endpoints: Partial<Record<IntegrationOAuthProviderId, OAuthEndpoints>>,
  ) {
    this.endpoints = endpoints.gitlab ?? DEFAULT_OAUTH_ENDPOINTS.gitlab;
  }

  authorization(): Record<string, string> {
    return { scope: GITLAB_SCOPE };
  }

  async authenticate(form: Record<string, string>): Promise<ConnectedAccount> {
    const token = await this.requestToken(form);
    const scopes = token.scope.split(/[\s,]+/);
    if (!scopes.some((s) => s === GITLAB_SCOPE || s === 'api')) {
      throw new MissingScopeError();
    }
    const user = await requestProvider(userSchema, `${this.endpoints.apiUrl}/user`, {
      headers: { authorization: `Bearer ${token.access_token}` },
    });
    return {
      credentials: toCredentials(token),
      accountId: String(user.id),
      accountLabel: user.username,
    };
  }

  async refresh(client: OAuthClient, { refreshToken }: Credentials): Promise<Credentials> {
    if (!refreshToken) throw new ReauthRequiredError('No refresh token');
    try {
      const token = await this.requestToken({
        grant_type: 'refresh_token',
        client_id: client.id,
        client_secret: client.secret,
        refresh_token: refreshToken,
      });
      return toCredentials(token, token.refresh_token ?? refreshToken);
    } catch (error) {
      if (error instanceof ProviderRejectedError) throw new ReauthRequiredError('Refresh refused');
      throw error;
    }
  }

  async *fetchData({ accessToken, cursor, now }: FetchContext): AsyncGenerator<Batch> {
    const oldest = new Date(now.getTime() - BACKFILL_DAYS * DAY_MS);
    const since = cursor ? new Date(cursor.getTime() - OVERLAP_DAYS * DAY_MS) : oldest;
    const headers = { authorization: `Bearer ${accessToken}` };

    const user = await requestProvider(userSchema, `${this.endpoints.apiUrl}/user`, { headers });

    // Merge requests created by the user are stored as PULL_REQUEST.
    yield* paginateList(
      (page) => {
        const params = new URLSearchParams({
          scope: 'created_by_me',
          state: 'all',
          order_by: 'updated_at',
          sort: 'desc',
          updated_after: since.toISOString(),
          per_page: '50',
          page: String(page),
        });
        return requestProvider(
          z.array(mergeRequestSchema),
          `${this.endpoints.apiUrl}/merge_requests?${params.toString()}`,
          { headers },
        );
      },
      (items) => ({
        records: items
          .filter((item) => new Date(item.created_at) >= oldest)
          .map((item) => normalizeMergeRequest(item)),
      }),
    );

    // Issues authored by the user.
    yield* paginateList(
      (page) => {
        const params = new URLSearchParams({
          scope: 'created_by_me',
          state: 'all',
          order_by: 'updated_at',
          sort: 'desc',
          updated_after: since.toISOString(),
          per_page: '50',
          page: String(page),
        });
        return requestProvider(
          z.array(issueSchema),
          `${this.endpoints.apiUrl}/issues?${params.toString()}`,
          {
            headers,
          },
        );
      },
      (items) => ({
        records: items
          .filter((item) => new Date(item.created_at) >= oldest)
          .map((item) => normalizeIssue(item)),
      }),
    );

    // Commits across member projects, originals before forks so SHAs dedupe cleanly.
    const projects: z.infer<typeof projectSchema>[] = [];
    for await (const page of paginateList(
      (pageNum) => {
        const params = new URLSearchParams({
          membership: 'true',
          order_by: 'last_activity_at',
          sort: 'desc',
          per_page: '50',
          page: String(pageNum),
        });
        return requestProvider(
          z.array(projectSchema),
          `${this.endpoints.apiUrl}/projects?${params.toString()}`,
          { headers },
        );
      },
      (items) => items,
      (item) => !item.last_activity_at || new Date(item.last_activity_at) >= since,
    )) {
      projects.push(...page);
    }

    projects.sort(
      (a, b) =>
        Number(Boolean(a.forked_from_project)) - Number(Boolean(b.forked_from_project)) ||
        a.path_with_namespace.localeCompare(b.path_with_namespace),
    );

    const seenCommits = new Set<string>();
    const authorEmails = new Set(
      [user.email, user.public_email]
        .filter((e): e is string => Boolean(e))
        .map((e) => e.toLowerCase()),
    );
    const authorName = user.name?.toLowerCase();

    for (const project of projects) {
      yield* paginateList(
        (pageNum) => {
          const params = new URLSearchParams({
            since: since.toISOString(),
            with_stats: 'true',
            per_page: '50',
            page: String(pageNum),
          });
          return requestProvider(
            z.array(commitSchema),
            `${this.endpoints.apiUrl}/projects/${project.id}/repository/commits?${params.toString()}`,
            { headers },
          );
        },
        (commits) => {
          const matching = commits.filter((c) => {
            if (new Date(c.authored_date) < oldest) return false;
            if (seenCommits.has(c.id)) return false;
            if (authorEmails.size === 0 && !authorName) return true;
            const cEmail = c.author_email?.toLowerCase();
            const cName = c.author_name?.toLowerCase();
            return (cEmail && authorEmails.has(cEmail)) || (authorName && cName === authorName);
          });
          for (const c of matching) seenCommits.add(c.id);
          return {
            records: matching.map((c) => normalizeCommit(project.path_with_namespace, c)),
          };
        },
      );
    }
  }

  disconnect(client: OAuthClient, { accessToken }: Credentials): Promise<Response> {
    const revokeUrl = this.endpoints.tokenUrl.replace(/\/token$/, '/revoke');
    return fetch(revokeUrl, {
      method: 'POST',
      headers: { accept: 'application/json', 'user-agent': 'LiiV' },
      body: new URLSearchParams({
        client_id: client.id,
        client_secret: client.secret,
        token: accessToken,
      }),
      signal: AbortSignal.timeout(10_000),
    });
  }

  private requestToken(form: Record<string, string>) {
    return requestProvider(tokenSchema, this.endpoints.tokenUrl, {
      method: 'POST',
      headers: { accept: 'application/json' },
      body: new URLSearchParams(form),
    });
  }
}

function toCredentials(
  token: z.infer<typeof tokenSchema>,
  fallbackRefreshToken?: string,
): Credentials {
  return {
    accessToken: token.access_token,
    refreshToken: token.refresh_token ?? fallbackRefreshToken,
    expiresAt: token.expires_in !== undefined ? Date.now() + token.expires_in * 1000 : undefined,
  };
}

async function* paginateList<T, R>(
  fetchPage: (page: number) => Promise<T[]>,
  convert: (items: T[]) => R,
  keep: (item: T) => boolean = () => true,
): AsyncGenerator<R> {
  for (let page = 1; ; page += 1) {
    const items = await fetchPage(page);
    if (items.length === 0) return;
    const stopIndex = items.findIndex((item) => !keep(item));
    const usable = stopIndex === -1 ? items : items.slice(0, stopIndex);
    if (usable.length > 0) yield convert(usable);
    if (stopIndex !== -1 || items.length < 50) return;
  }
}

function repositoryFromReference(fullRef: string | undefined, sep: string): string {
  if (!fullRef) return 'gitlab';
  const idx = fullRef.lastIndexOf(sep);
  return idx > 0 ? fullRef.slice(0, idx) : 'gitlab';
}

function instant(value: string) {
  const at = new Date(value);
  return { occurredAt: at, startedAt: at, endedAt: at, durationMinutes: null };
}

export function normalizeCommit(repository: string, commit: GitLabCommit): ActivityRecord {
  return {
    ...instant(commit.authored_date),
    externalId: `commit:${commit.id}`,
    type: 'COMMIT',
    title: commit.title || commit.id.slice(0, 7),
    url: commit.web_url ?? null,
    detail: {
      table: 'coding',
      data: {
        repository,
        reference: commit.id,
        additions: commit.stats?.additions,
        deletions: commit.stats?.deletions,
      },
    },
  };
}

export function normalizeMergeRequest(mr: GitLabMergeRequest): ActivityRecord {
  return {
    ...instant(mr.created_at),
    externalId: `pull:${mr.id}`,
    type: 'PULL_REQUEST',
    title: mr.title,
    url: mr.web_url,
    detail: {
      table: 'coding',
      data: {
        repository: repositoryFromReference(mr.references?.full, '!'),
        reference: `!${mr.iid}`,
        state: mr.state.toLowerCase(),
      },
    },
  };
}

export function normalizeIssue(issue: GitLabIssue): ActivityRecord {
  return {
    ...instant(issue.created_at),
    externalId: `issue:${issue.id}`,
    type: 'ISSUE',
    title: issue.title,
    url: issue.web_url,
    detail: {
      table: 'coding',
      data: {
        repository: repositoryFromReference(issue.references?.full, '#'),
        reference: `#${issue.iid}`,
        state: issue.state.toLowerCase(),
      },
    },
  };
}
