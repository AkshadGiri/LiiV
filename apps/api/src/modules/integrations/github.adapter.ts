import { Inject, Injectable } from '@nestjs/common';
import type { OAuthProviderId } from '@liiv/shared';
import { z } from 'zod';
import type { ActivityRecord } from '../activities/activity.records';
import {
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
import {
  ProviderRejectedError,
  RateLimitedError,
  ReauthRequiredError,
  requestProvider,
  retryTime,
} from './provider-client';

/** Commits are often pushed days after they were made, so each sync looks back this far. */
const OVERLAP_DAYS = 7;

const tokenSchema = z.object({
  access_token: z.string().min(1),
  scope: z.string().default(''),
  /** Present when the GitHub app uses expiring tokens. */
  refresh_token: z.string().optional(),
  expires_in: z.coerce.number().optional(),
});
const userSchema = z.object({ id: z.number(), login: z.string() });

const pageInfo = z.object({ hasNextPage: z.boolean(), endCursor: z.string().nullable() });
/** Items are null when an organization blocks access to them. */
const connection = <T extends z.ZodType>(node: T) =>
  z.object({ nodes: z.array(node.nullable()), pageInfo });

const repositoriesSchema = z.object({
  viewer: z.object({
    id: z.string(),
    repositories: connection(
      z.object({
        id: z.string(),
        nameWithOwner: z.string(),
        isFork: z.boolean(),
        pushedAt: z.string().nullable(),
      }),
    ),
  }),
});
const commitSchema = z.object({
  oid: z.string(),
  messageHeadline: z.string(),
  authoredDate: z.string(),
  url: z.string(),
  additions: z.number(),
  deletions: z.number(),
});
const historySchema = z.object({
  node: z
    .object({
      defaultBranchRef: z
        .object({ target: z.object({ history: connection(commitSchema) }) })
        .nullable(),
    })
    .nullable(),
});
const itemSchema = z.object({
  id: z.string(),
  number: z.number(),
  title: z.string(),
  url: z.string(),
  state: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  additions: z.number().optional(),
  deletions: z.number().optional(),
  repository: z.object({ nameWithOwner: z.string() }),
});
const itemsSchema = z.object({ viewer: z.object({ items: connection(itemSchema) }) });

type Commit = z.infer<typeof commitSchema>;
type Item = z.infer<typeof itemSchema>;

const REPOSITORIES = `query($after: String) {
  viewer {
    id
    repositories(first: 50, after: $after, orderBy: {field: PUSHED_AT, direction: DESC},
      affiliations: [OWNER, COLLABORATOR, ORGANIZATION_MEMBER],
      ownerAffiliations: [OWNER, COLLABORATOR, ORGANIZATION_MEMBER]) {
      nodes { id nameWithOwner isFork pushedAt }
      pageInfo { hasNextPage endCursor }
    }
  }
}`;
const HISTORY = `query($repository: ID!, $author: ID!, $since: GitTimestamp!, $after: String) {
  node(id: $repository) {
    ... on Repository {
      defaultBranchRef {
        target {
          ... on Commit {
            history(first: 100, after: $after, since: $since, author: {id: $author}) {
              nodes { oid messageHeadline authoredDate url additions deletions }
              pageInfo { hasNextPage endCursor }
            }
          }
        }
      }
    }
  }
}`;
const items = (field: string, extra = '') => `query($after: String) {
  viewer {
    items: ${field}(first: 100, after: $after, orderBy: {field: UPDATED_AT, direction: DESC}) {
      nodes { id number title url state createdAt updatedAt ${extra} repository { nameWithOwner } }
      pageInfo { hasNextPage endCursor }
    }
  }
}`;
const PULL_REQUESTS = items('pullRequests', 'additions deletions');
const ISSUES = items('issues');

const toCredentials = (token: z.infer<typeof tokenSchema>): Credentials => ({
  accessToken: token.access_token,
  refreshToken: token.refresh_token,
  expiresAt: token.expires_in ? Date.now() + token.expires_in * 1000 : undefined,
});

/** Reads commits, pull requests and issues written by the connected user. */
@Injectable()
export class GitHubAdapter implements IntegrationAdapter {
  readonly id = 'github';
  readonly name = 'GitHub';
  readonly category = 'CODING';
  readonly oauthProvider = 'github';
  private readonly endpoints: OAuthEndpoints;

  constructor(@Inject(OAUTH_ENDPOINTS) endpoints: Record<OAuthProviderId, OAuthEndpoints>) {
    this.endpoints = endpoints.github;
  }

  authorization({ includePrivate }: { includePrivate: boolean }): Record<string, string> {
    // GitHub has no read-only scope for private repositories, so the wider one is opt-in.
    return { scope: includePrivate ? 'read:user repo' : 'read:user' };
  }

  async authenticate(form: Record<string, string>): Promise<ConnectedAccount> {
    const token = await this.requestToken(form);
    if (!token.scope.split(/[\s,]+/).some((name) => name === 'read:user' || name === 'user')) {
      throw new MissingScopeError();
    }
    const user = await requestProvider(userSchema, `${this.endpoints.apiUrl}/user`, {
      headers: { authorization: `Bearer ${token.access_token}` },
    });
    return {
      credentials: toCredentials(token),
      accountId: String(user.id),
      accountLabel: user.login,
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
      return toCredentials(token);
    } catch (error) {
      // GitHub reports a refused refresh token as status 200 without an access token.
      if (error instanceof ProviderRejectedError) throw new ReauthRequiredError('Refresh refused');
      throw error;
    }
  }

  async *fetchData({ accessToken, cursor, now }: FetchContext): AsyncGenerator<Batch> {
    const oldest = new Date(now.getTime() - BACKFILL_DAYS * DAY_MS);
    const since = cursor ? new Date(cursor.getTime() - OVERLAP_DAYS * DAY_MS) : oldest;
    const query = <T>(schema: z.ZodType<T>, text: string, variables: object) =>
      this.query(accessToken, schema, text, variables);

    for (const [text, type] of [
      [PULL_REQUESTS, 'PULL_REQUEST'],
      [ISSUES, 'ISSUE'],
    ] as const) {
      yield* pages(
        async (after) => (await query(itemsSchema, text, { after })).viewer.items,
        // Sorted by last update, so everything after an older one is older too.
        (item) => new Date(item.updatedAt) >= since,
        (page) => ({
          records: page
            .filter(({ createdAt }) => new Date(createdAt) >= oldest)
            .map((item) => normalizeItem(type, item)),
        }),
      );
    }

    let author = '';
    const repositories: { id: string; nameWithOwner: string; isFork: boolean }[] = [];
    for await (const page of pages(
      async (after) => {
        const { viewer } = await query(repositoriesSchema, REPOSITORIES, { after });
        author = viewer.id;
        return viewer.repositories;
      },
      ({ pushedAt }) => pushedAt !== null && new Date(pushedAt) >= since,
      (found) => found,
    )) {
      repositories.push(...page);
    }
    // Forks repeat commits. A fixed order, originals first, keeps each one in the same repository.
    repositories.sort(
      (a, b) =>
        Number(a.isFork) - Number(b.isFork) || a.nameWithOwner.localeCompare(b.nameWithOwner),
    );
    const seen = new Set<string>();
    for (const { id: repository, nameWithOwner } of repositories) {
      yield* pages(
        async (after) => {
          const variables = { repository, author, since: since.toISOString(), after };
          const { node } = await query(historySchema, HISTORY, variables);
          return node?.defaultBranchRef?.target.history ?? null;
        },
        () => true,
        (commits) => {
          const fresh = commits.filter(({ oid }) => !seen.has(oid));
          for (const { oid } of fresh) seen.add(oid);
          return { records: fresh.map((commit) => normalizeCommit(nameWithOwner, commit)) };
        },
      );
    }
  }

  async disconnect(client: OAuthClient, { accessToken }: Credentials): Promise<void> {
    const basic = Buffer.from(`${client.id}:${client.secret}`).toString('base64');
    await fetch(`${this.endpoints.apiUrl}/applications/${client.id}/token`, {
      method: 'DELETE',
      headers: {
        accept: 'application/vnd.github+json',
        'user-agent': 'LiiV',
        authorization: `Basic ${basic}`,
      },
      body: JSON.stringify({ access_token: accessToken }),
      signal: AbortSignal.timeout(10_000),
    });
  }

  private requestToken(form: Record<string, string>) {
    return requestProvider(tokenSchema, this.endpoints.tokenUrl, {
      method: 'POST',
      body: new URLSearchParams(form),
    });
  }

  private async query<T>(
    accessToken: string,
    schema: z.ZodType<T>,
    query: string,
    variables: object,
  ): Promise<T> {
    const { data, errors } = await requestProvider(
      z.object({
        data: z.unknown(),
        errors: z.array(z.object({ type: z.string().optional() })).optional(),
      }),
      `${this.endpoints.apiUrl}/graphql`,
      {
        method: 'POST',
        headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
        body: JSON.stringify({ query, variables }),
      },
    );
    // GraphQL reports this with status 200.
    if (errors?.some(({ type }) => type === 'RATE_LIMITED')) {
      throw new RateLimitedError(retryTime(new Headers()));
    }
    // Other errors can accompany usable data, for example when one organization blocks access.
    const parsed = schema.safeParse(data);
    if (!parsed.success) throw new ProviderRejectedError('Unexpected response');
    return parsed.data;
  }
}

/** Follows cursors until the last page or the first item that is not wanted. */
async function* pages<T, R>(
  load: (after: string | null) => Promise<{
    nodes: (T | null)[];
    pageInfo: z.infer<typeof pageInfo>;
  } | null>,
  wanted: (item: T) => boolean,
  convert: (items: T[]) => R,
): AsyncGenerator<R> {
  let after: string | null = null;
  do {
    const page = await load(after);
    if (!page) return;
    const found = page.nodes.filter((node): node is T & NonNullable<typeof node> => node !== null);
    const end = found.findIndex((item) => !wanted(item));
    yield convert(end === -1 ? found : found.slice(0, end));
    if (end !== -1) return;
    after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
  } while (after !== null);
}

export function normalizeCommit(repository: string, commit: Commit): ActivityRecord {
  const { oid, additions, deletions } = commit;
  return {
    ...instant(commit.authoredDate),
    // Without the repository, so a commit that is also in a fork counts once.
    externalId: `commit:${oid}`,
    type: 'COMMIT',
    title: commit.messageHeadline || oid.slice(0, 7),
    url: commit.url,
    detail: { table: 'coding', data: { repository, reference: oid, additions, deletions } },
  };
}

export function normalizeItem(type: 'PULL_REQUEST' | 'ISSUE', item: Item): ActivityRecord {
  return {
    ...instant(item.createdAt),
    externalId: `${type === 'ISSUE' ? 'issue' : 'pull'}:${item.id}`,
    type,
    title: item.title,
    url: item.url,
    detail: {
      table: 'coding',
      data: {
        repository: item.repository.nameWithOwner,
        reference: `#${item.number}`,
        additions: item.additions,
        deletions: item.deletions,
        state: item.state.toLowerCase(),
      },
    },
  };
}

function instant(value: string) {
  const at = new Date(value);
  return { occurredAt: at, startedAt: at, endedAt: at, durationMinutes: null };
}
