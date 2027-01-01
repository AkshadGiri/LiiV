import type { ImportInfo, IntegrationInfo, SyncRunInfo } from '@liiv/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { IntegrationsContent } from '@/features/integrations/integrations-content';
import { renderApp } from './helpers';
import { url } from './setup';

const run: SyncRunInfo = {
  id: 'run',
  trigger: 'MANUAL',
  status: 'SUCCEEDED',
  created: 4,
  updated: 0,
  deleted: 1,
  message: null,
  createdAt: '2026-03-01T10:00:00.000Z',
  finishedAt: '2026-03-01T10:01:00.000Z',
};
const connection: NonNullable<IntegrationInfo['connection']> = {
  accountLabel: 'ada-codes',
  status: 'ACTIVE',
  includesPrivate: false,
  connectedAt: run.createdAt,
  lastSyncedAt: run.finishedAt,
  nextSyncAt: '2026-03-01T16:01:00.000Z',
  latestRun: run,
  recent: { succeeded: 11, failed: 1 },
};
const github = (change: Partial<typeof connection> = {}): IntegrationInfo => ({
  id: 'github',
  available: true,
  connection: { ...connection, ...change },
});
const calendar: IntegrationInfo = { id: 'google_calendar', available: false, connection: null };
const csvImport: ImportInfo = {
  id: 'import',
  kind: 'fitness',
  fileName: 'runs.csv',
  status: 'SUCCEEDED',
  imported: 12,
  duplicates: 2,
  invalid: 1,
  errors: [{ row: 7, message: 'start: must not be in the future' }],
  message: null,
  createdAt: run.createdAt,
};

/** Serves the current lists, and records every request that changes something. */
function serve(state: { integrations?: IntegrationInfo[]; imports?: ImportInfo[] }) {
  const changes: { request: string; init: RequestInit }[] = [];
  const mock = vi.fn<typeof fetch>((input, init) => {
    const path = input as string;
    if (init?.method && init.method !== 'GET') {
      changes.push({ request: `${init.method} ${path}`, init });
    }
    const data = path.endsWith('/runs')
      ? [run]
      : path.startsWith('/api/imports')
        ? (state.imports ?? [])
        : path === '/api/integrations'
          ? (state.integrations ?? [])
          : [];
    const body = JSON.stringify({ data, meta: { requestId: 'r' } });
    return Promise.resolve(new Response(body, { status: 200 }));
  });
  vi.stubGlobal('fetch', mock);
  return { mock, changes, state };
}

describe('integrations', () => {
  it('explains an integration the server cannot offer', async () => {
    serve({ integrations: [calendar] });
    renderApp(<IntegrationsContent />);
    expect(await screen.findByText(/Google Calendar is not set up/)).toBeVisible();
    expect(screen.queryByRole('link', { name: /Connect/ })).toBeNull();
  });

  it('asks for private repositories only when chosen', async () => {
    serve({ integrations: [{ ...github(), connection: null }] });
    renderApp(<IntegrationsContent />);
    const link = await screen.findByRole('link', { name: 'Connect GitHub' });
    expect(link).toHaveAttribute('href', '/api/integrations/github/connect');
    await userEvent.click(screen.getByRole('checkbox', { name: /private/ }));
    expect(link).toHaveAttribute('href', '/api/integrations/github/connect?private=true');
  });

  it('syncs, shows history and keeps records unless told otherwise', async () => {
    const { changes } = serve({ integrations: [github()] });
    renderApp(<IntegrationsContent />);
    await userEvent.click(await screen.findByRole('button', { name: 'Sync now' }));
    await userEvent.click(screen.getByRole('button', { name: 'Sync history' }));
    expect(await screen.findByText('4 new, 1 removed')).toBeVisible();

    await userEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    const form = within(screen.getByRole('group', { name: 'Disconnect GitHub' }));
    await userEvent.click(form.getByRole('button', { name: 'Disconnect and keep records' }));
    await userEvent.click(form.getByRole('checkbox'));
    await userEvent.click(form.getByRole('button', { name: 'Disconnect and delete records' }));
    expect(changes.map(({ request }) => request)).toEqual([
      'POST /api/integrations/github/sync',
      'DELETE /api/integrations/github?deleteRecords=false',
      'DELETE /api/integrations/github?deleteRecords=true',
    ]);
  });

  it('polls during a sync and then reloads the dashboards', async () => {
    const running = { ...run, status: 'RUNNING' as const, finishedAt: null };
    const { state, mock } = serve({ integrations: [github({ latestRun: running })] });
    renderApp(<IntegrationsContent />);
    expect(await screen.findByRole('button', { name: 'Syncing' })).toBeDisabled();
    state.integrations = [github()];
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sync now' })).toBeEnabled(), {
      timeout: 3_000,
    });
    const requests = mock.mock.calls.length;
    await new Promise((resolve) => setTimeout(resolve, 1_700));
    expect(mock.mock.calls).toHaveLength(requests);
  });

  it('offers to reconnect and says why', async () => {
    const latestRun = { ...run, status: 'FAILED' as const, message: 'Access was withdrawn.' };
    serve({ integrations: [github({ status: 'NEEDS_REAUTH', latestRun })] });
    renderApp(<IntegrationsContent />);
    expect(await screen.findByText('Access was withdrawn.')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Reconnect GitHub' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Sync now' })).toBeNull();
  });

  it('reports the outcome of connecting, but never a connection that does not exist', async () => {
    url.search = 'error=connect_scope';
    serve({ integrations: [github()] });
    const { unmount } = renderApp(<IntegrationsContent />);
    expect(screen.getByRole('alert')).toHaveTextContent(/did not get the access/);
    unmount();
    url.search = 'connected=google_calendar';
    serve({ integrations: [github(), calendar] });
    renderApp(<IntegrationsContent />);
    await screen.findByText('ada-codes');
    expect(screen.queryByText(/is connected\./)).toBeNull();
  });

  it('offers neither connecting nor importing in a demo', async () => {
    serve({ integrations: [{ ...github(), connection: null }] });
    renderApp(<IntegrationsContent />, { demoExpiresAt: '2026-03-02T10:00:00.000Z' });
    expect(await screen.findByText('Not connected')).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Connect GitHub' })).toBeNull();
    expect(screen.queryByLabelText('CSV file')).toBeNull();
  });

  it('renders GitLab integration card when configured and unavailable state when unconfigured', async () => {
    const gitlabUnavailable: IntegrationInfo = { id: 'gitlab', available: false, connection: null };
    const { unmount } = renderApp(<IntegrationsContent />);
    unmount();

    serve({ integrations: [gitlabUnavailable] });
    renderApp(<IntegrationsContent />);
    expect(await screen.findByRole('heading', { name: 'GitLab' })).toBeVisible();
    expect(screen.getByText(/GitLab is not set up on this LiiV server/)).toBeVisible();
    unmount();

    const gitlabAvailable: IntegrationInfo = { id: 'gitlab', available: true, connection: null };
    serve({ integrations: [gitlabAvailable] });
    renderApp(<IntegrationsContent />);
    const connectLink = await screen.findByRole('link', { name: 'Connect GitLab' });
    expect(connectLink).toHaveAttribute('href', '/api/integrations/gitlab/connect');
  });
});

describe('CSV import', () => {
  it('checks the file, then sends it unchanged', async () => {
    const { changes } = serve({});
    renderApp(<IntegrationsContent />);
    await userEvent.click(screen.getByRole('button', { name: 'Import' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Choose a CSV file.');

    const input = screen.getByLabelText('CSV file');
    const large = new File(['x'.repeat(2 * 1024 * 1024 + 1)], 'large.csv');
    await userEvent.upload(input, large);
    await userEvent.click(screen.getByRole('button', { name: 'Import' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/larger than 2 MB/);
    expect(changes).toHaveLength(0);

    await userEvent.selectOptions(screen.getByLabelText('What the file contains'), 'sleep');
    const file = new File(['start,end\n'], 'my nights.csv', { type: 'text/csv' });
    await userEvent.upload(input, file);
    await userEvent.click(screen.getByRole('button', { name: 'Import' }));
    await waitFor(() => expect(changes).toHaveLength(1));
    expect(changes[0]).toMatchObject({
      request: 'POST /api/imports?kind=sleep&fileName=my+nights.csv',
      init: { headers: { 'content-type': 'text/csv' }, body: file },
    });
  });

  it('lists results with row errors and confirms before undoing', async () => {
    const { changes } = serve({ imports: [csvImport] });
    renderApp(<IntegrationsContent />);
    expect(await screen.findByText('12 imported, 2 already there, 1 skipped')).toBeVisible();
    expect(screen.getByText('Row 7: start: must not be in the future')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Undo runs.csv' }));
    expect(changes).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'Delete records' }));
    expect(changes.map(({ request }) => request)).toEqual(['DELETE /api/imports/import']);
  });
});
