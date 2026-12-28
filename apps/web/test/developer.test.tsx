import type { ApiKeyInfo, ApiUsage, NewApiKey } from '@liiv/shared';
import { PUBLIC_ENDPOINTS } from '@liiv/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DeveloperContent } from '@/features/developer/developer-content';
import { EXAMPLES, requestPath } from '@/features/developer/examples';
import { renderApp } from './helpers';
import { url } from './setup';

const SECRET = 'liiv_secret-shown-once';
const key: ApiKeyInfo = {
  id: 'k1',
  name: 'Dashboard',
  preview: 'liiv_secret',
  scopes: ['coding:read', 'sleep:read'],
  createdAt: '2026-03-01T10:00:00.000Z',
  lastUsedAt: null,
  expiresAt: null,
  requestCount: 1234,
};
const noUsage: ApiUsage = { daily: [], recent: [] };

/** Serves the portal's data and records every other request. */
function serve({ keys = [], usage = noUsage }: { keys?: ApiKeyInfo[]; usage?: ApiUsage }) {
  const sent: { request: string; init: RequestInit }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>((input, init = {}) => {
      const path = input as string;
      const method = init.method ?? 'GET';
      if (method !== 'GET' || path.startsWith('/api/v1')) {
        sent.push({ request: `${method} ${path}`, init });
      }
      const created: NewApiKey = { ...key, secret: SECRET };
      const data = path.startsWith('/api/v1')
        ? { hello: 'world' }
        : path === '/api/developer/usage'
          ? usage
          : method === 'POST'
            ? created
            : method === 'DELETE'
              ? null
              : keys;
      const body = JSON.stringify({ data, meta: { requestId: 'r' } });
      return Promise.resolve(
        new Response(body, { status: 200, headers: { 'x-ratelimit-remaining': '119' } }),
      );
    }),
  );
  return sent;
}

describe('API keys', () => {
  it('needs a name and a permission, then shows the secret once', async () => {
    const sent = serve({});
    renderApp(<DeveloperContent />);
    await userEvent.click(await screen.findByRole('button', { name: 'Create key' }));
    const form = within(screen.getByRole('dialog', { name: 'Create API key' }));
    await userEvent.click(form.getByRole('button', { name: 'Create key' }));
    expect(form.getByText('Required')).toBeVisible();
    expect(form.getByText('Choose at least one')).toBeVisible();
    expect(sent).toHaveLength(0);

    await userEvent.type(form.getByLabelText('Name'), 'Dashboard');
    await userEvent.click(form.getByLabelText('Sleep'));
    await userEvent.click(form.getByLabelText('Coding'));
    await userEvent.click(form.getByRole('button', { name: 'Create key' }));

    const saved = within(await screen.findByRole('dialog', { name: 'Save your API key' }));
    expect(saved.getByText(SECRET)).toBeVisible();
    expect(JSON.parse(sent[0]!.init.body as string)).toEqual({
      name: 'Dashboard',
      scopes: ['coding:read', 'sleep:read'],
      expiresInDays: 90,
    });
    await userEvent.click(saved.getByRole('button', { name: 'I saved it' }));
    expect(screen.queryByText(SECRET)).toBeNull();
  });

  it('confirms before rotating or revoking', async () => {
    const sent = serve({ keys: [key] });
    renderApp(<DeveloperContent />);
    expect(await screen.findByText('1,234')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Revoke Dashboard' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(sent).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'Revoke Dashboard' }));
    await userEvent.click(screen.getByRole('button', { name: 'Revoke key' }));
    await userEvent.click(screen.getByRole('button', { name: 'Rotate Dashboard' }));
    await userEvent.click(screen.getByRole('button', { name: 'Rotate key' }));
    expect(await screen.findByText(SECRET)).toBeVisible();
    expect(sent.map(({ request }) => request)).toEqual([
      'DELETE /api/developer/keys/k1',
      'POST /api/developer/keys/k1/rotate',
    ]);
  });

  it('marks an expired key, which can only be revoked', async () => {
    serve({ keys: [{ ...key, expiresAt: '2026-03-02T10:00:00.000Z' }] });
    renderApp(<DeveloperContent />);
    expect((await screen.findAllByText('Expired')).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Rotate Dashboard' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Revoke Dashboard' })).toBeVisible();
  });
});

describe('explorer', () => {
  it('sends the request as a program would and shows the answer', async () => {
    url.search = 'tab=explorer';
    const sent = serve({});
    renderApp(<DeveloperContent />);
    expect(screen.getByRole('button', { name: 'Send request' })).toBeDisabled();
    await userEvent.selectOptions(screen.getByLabelText('Endpoint'), '/coding/summary');
    await userEvent.selectOptions(screen.getByLabelText('Trend per'), 'week');
    await userEvent.type(screen.getByLabelText('API key'), SECRET);
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }));
    await waitFor(() => expect(screen.getByText('Status 200')).toBeVisible());
    expect(screen.getByLabelText('Response body')).toHaveTextContent('"hello": "world"');
    expect(screen.getByText('119 of 120 requests left this minute')).toBeVisible();
    expect(sent[0]).toMatchObject({
      request: 'GET /api/v1/coding/summary?granularity=week',
      init: { headers: { authorization: `Bearer ${SECRET}` }, credentials: 'omit' },
    });
    // Examples can be shared, so they must not contain the key.
    for (const language of ['cURL', 'JavaScript', 'Python']) {
      await userEvent.click(screen.getByRole('button', { name: language }));
      const example = screen.getByLabelText(`${language} example`);
      expect(example).toHaveTextContent('/api/v1/coding/summary?granularity=week');
      expect(example).toHaveTextContent('LIIV_API_KEY');
      expect(example).not.toHaveTextContent(SECRET);
    }
  });

  it('encodes values, so they cannot change the request or break out of an example', () => {
    const list = PUBLIC_ENDPOINTS.find(({ path }) => path === '/activities')!;
    const one = PUBLIC_ENDPOINTS.find(({ path }) => path === '/activities/{id}')!;
    const search = requestPath(list, { search: ' "$(rm)" & x', from: '' });
    expect(search).toBe('/activities?search=%22%24%28rm%29%22+%26+x');
    expect(requestPath(one, { id: '../profile?a="' })).toBe('/activities/..%2Fprofile%3Fa%3D%22');
    expect(EXAMPLES.cURL(`https://liiv.test${search}`)).not.toContain('$(');
  });
});

describe('usage', () => {
  it('says when there is nothing to show', async () => {
    url.search = 'tab=usage';
    serve({});
    renderApp(<DeveloperContent />);
    expect(await screen.findByText('No requests yet')).toBeVisible();
  });

  it('picks up requests that are recorded while it is open', async () => {
    url.search = 'tab=usage';
    const usage: ApiUsage = { daily: [], recent: [] };
    serve({ usage });
    renderApp(<DeveloperContent />);
    await screen.findByText('No requests yet');
    usage.recent.push({
      id: 'late',
      keyName: 'Dashboard',
      path: '/api/v1/sleep/summary',
      status: 200,
      durationMs: 5,
      requestId: 'req-late',
      createdAt: '2026-03-01T10:00:00.000Z',
    });
    expect(await screen.findByText('req-late', {}, { timeout: 4_500 })).toBeVisible();
  });

  it('shows requests per day and the latest ones', async () => {
    url.search = 'tab=usage';
    serve({
      usage: {
        daily: [{ date: '2026-03-01', requests: 5, errors: 2 }],
        recent: [
          {
            id: 'q',
            keyName: 'Dashboard',
            path: '/api/v1/profile',
            status: 403,
            durationMs: 12,
            requestId: 'req-1',
            createdAt: '2026-03-01T10:00:00.000Z',
          },
        ],
      },
    });
    renderApp(<DeveloperContent />);
    const chart = await screen.findByRole('figure', { name: 'API requests per day' });
    const row = within(chart).getByText('1 Mar').closest('tr');
    expect(row).toHaveTextContent('1 Mar32');
    const recent = within(screen.getByRole('region', { name: 'Recent requests' }));
    expect(recent.getByText('403')).toBeVisible();
    expect(recent.getByText('req-1')).toBeVisible();
  });
});
