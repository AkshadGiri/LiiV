import type { Dashboard, NewWebhook, Notifications, Overview, Privacy } from '@liiv/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CalendarChart, calendarShade } from '@/components/charts/calendar-chart';
import { calendarRange } from '@/features/analytics/activity-calendar';
import { DashboardView } from '@/features/dashboards/dashboard-view';
import { Webhooks } from '@/features/developer/webhooks';
import { NotificationBell } from '@/features/notifications/notification-bell';
import { DeleteAccount } from '@/features/settings/delete-account';
import { ExportData } from '@/features/settings/export-data';
import { PrivacySettings } from '@/features/settings/privacy-settings';
import { account, apiError, renderApp } from './helpers';
import { router, url } from './setup';

type Reply = { status?: number; data?: unknown; body?: unknown };

/** Answers `METHOD /path` and records what was sent. */
function serve(routes: Record<string, Reply | (() => Reply)>) {
  const sent: { request: string; body: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>((input, init) => {
      const path = (input as string).replace(/^\/api/, '').replace(/\?.*/, '');
      const request = `${init?.method ?? 'GET'} ${path}`;
      const route = routes[request];
      if (!route) throw new Error(`Unexpected request: ${request}`);
      const { status = 200, data = null, body } = typeof route === 'function' ? route() : route;
      if (init?.method && init.method !== 'GET') {
        sent.push({ request, body: init.body ? JSON.parse(init.body as string) : null });
      }
      const envelope = body ?? { data, meta: { requestId: 'r' } };
      return Promise.resolve(new Response(JSON.stringify(envelope), { status }));
    }),
  );
  return sent;
}

describe('calendar', () => {
  it('covers 52 weeks that start on a Monday', () => {
    expect(calendarRange('2026-12-30')).toEqual({ from: '2026-01-05', to: '2026-12-30' });
    // A Sunday ends its week, and a Monday starts one.
    expect(calendarRange('2026-12-27').from).toBe('2025-12-29');
    expect(calendarRange('2026-12-28').from).toBe('2026-01-05');
  });

  it('takes its steps from the days that have records', () => {
    const shades = (counts: number[]) =>
      counts.map(calendarShade(counts.map((count) => ({ date: '', count }))));
    expect(shades([1, 2, 3, 400])).toEqual([30, 53, 76, 100]);
    expect(shades([1, 1, 1])).toEqual([100, 100, 100]);
  });

  it('is one tab stop, moves with the arrow keys and opens a day', async () => {
    const days = Array.from({ length: 10 }, (_, index) => ({
      date: `2026-01-${String(index + 5).padStart(2, '0')}`,
      count: index,
    }));
    const onSelect = vi.fn();
    renderApp(<CalendarChart days={days} color="red" onSelect={onSelect} />);
    await userEvent.tab();
    expect(screen.getByRole('button', { name: /14 January 2026: 9 records/ })).toHaveFocus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(screen.getByRole('button', { name: /7 January 2026: 2 records/ })).toHaveFocus();
    await userEvent.keyboard('{ArrowUp}{Enter}');
    expect(onSelect).toHaveBeenCalledWith('2026-01-06');
    await userEvent.keyboard('{ArrowLeft}');
    expect(screen.getByRole('button', { name: /6 January 2026: 1 record$/ })).toHaveFocus();
  });
});

describe('dashboards', () => {
  const overview = { daily: [], highlights: [] } as unknown as Overview;
  const dashboard: Dashboard = {
    id: 'd1',
    name: 'Mornings',
    widgets: [
      { id: 'a', type: 'stat', category: 'SLEEP', stat: 'avgSleepMinutes' },
      { id: 'b', type: 'findings' },
    ],
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
  const data = {
    'GET /dashboards/d1': { data: dashboard },
    'GET /insights': { data: { findings: [], sources: [] } },
    'GET /analytics/overview': { data: overview },
    'GET /analytics/categories/SLEEP': {
      data: { stats: [{ key: 'avgSleepMinutes', value: 450, previous: null }] },
    },
    'GET /analytics/categories/FITNESS': { data: { stats: [], breakdown: [] } },
  };

  it('shows the chosen numbers', async () => {
    serve(data);
    renderApp(<DashboardView id="d1" />);
    expect(await screen.findByText('7h 30m')).toBeVisible();
    expect(screen.getByRole('heading', { level: 1, name: 'Mornings' })).toBeVisible();
  });

  it('adds, moves and removes widgets, and saves only then', async () => {
    url.search = 'edit=1';
    const sent = serve({ ...data, 'PUT /dashboards/d1': { data: dashboard } });
    renderApp(<DashboardView id="d1" />);
    await userEvent.selectOptions(await screen.findByLabelText('Widget'), 'breakdown');
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'FITNESS');
    await userEvent.click(screen.getByRole('button', { name: 'Add widget' }));
    await userEvent.click(screen.getByRole('button', { name: 'Move Time by workout up' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remove Average sleep' }));
    const name = screen.getByLabelText('Dashboard name');
    await userEvent.clear(name);
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Enter a name')).toBeVisible();
    expect(sent).toEqual([]);
    await userEvent.type(name, 'Days');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.body).toMatchObject({
      name: 'Days',
      widgets: [{ type: 'breakdown', category: 'FITNESS' }, { type: 'findings' }],
    });
  });

  it('says when a dashboard does not exist', async () => {
    serve({ 'GET /dashboards/x': { status: 404, body: apiError('NOT_FOUND', 'No.') } });
    renderApp(<DashboardView id="x" />);
    expect(await screen.findByText('This dashboard does not exist')).toBeVisible();
  });
});

it('marks notifications as read when the list opens', async () => {
  const notifications: Notifications = {
    unread: 1,
    items: [
      {
        id: 'n',
        tone: 'problem',
        title: 'GitHub needs to be reconnected',
        detail: 'Access was withdrawn.',
        href: '/integrations',
        read: false,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ],
  };
  const sent = serve({
    'GET /notifications': { data: notifications },
    'POST /notifications/read': {},
  });
  renderApp(<NotificationBell />);
  await userEvent.click(await screen.findByRole('button', { name: 'Notifications, 1 unread' }));
  expect(screen.getByRole('link', { name: /GitHub needs to be reconnected/ })).toHaveAttribute(
    'href',
    '/integrations',
  );
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(await screen.findByRole('button', { name: 'Notifications', hidden: true })).toBeVisible();
});

describe('settings', () => {
  it('saves one privacy choice, and goes back if that fails', async () => {
    const stored: Privacy = { apiCategories: ['CODING', 'SLEEP'], aiCategories: [] };
    let reply: Reply = { data: { ...stored, apiCategories: ['CODING'] } };
    const sent = serve({
      'GET /account/privacy': { data: stored },
      'PATCH /account/privacy': () => reply,
    });
    renderApp(<PrivacySettings />);
    const sleep = await screen.findByLabelText('Sleep may be used by programs');
    await userEvent.click(sleep);
    await waitFor(() => expect(sleep).toBeEnabled());
    expect(sent[0]?.body).toEqual({ apiCategories: ['CODING'] });
    expect(sleep).not.toBeChecked();
    reply = { status: 500, body: apiError('INTERNAL', 'Failed.') };
    await userEvent.click(sleep);
    await waitFor(() => expect(sleep).toBeEnabled());
    expect(sleep).not.toBeChecked();
  });

  it('downloads a file with the name from the server', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      names.push(this.download);
    });
    const names: string[] = [];
    const headers = { 'content-disposition': 'attachment; filename="liiv-export.csv"' };
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('a,b', { headers })));
    renderApp(<ExportData />);
    await userEvent.click(screen.getByRole('button', { name: 'Download CSV' }));
    await waitFor(() => expect(names).toEqual(['liiv-export.csv']));
    click.mockRestore();
  });

  it('deletes the account only after the email address was typed', async () => {
    const sent = serve({ 'POST /account/delete': {} });
    renderApp(<DeleteAccount />);
    await userEvent.click(screen.getByRole('button', { name: 'Delete account' }));
    const confirm = screen.getByRole('button', { name: 'Delete account for good' });
    await userEvent.type(screen.getByLabelText('Type your email address to confirm'), 'ada@');
    expect(confirm).toBeDisabled();
    await userEvent.type(
      screen.getByLabelText('Type your email address to confirm'),
      'example.test',
    );
    await userEvent.type(screen.getByLabelText('Your password'), 'secret');
    await userEvent.click(confirm);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/login'));
    expect(sent[0]?.body).toEqual({ email: account.email, password: 'secret' });
  });
});

describe('webhooks', () => {
  it('needs an address and an event, then shows the secret once', async () => {
    const created: NewWebhook = {
      id: 'w',
      url: 'https://example.com/hook',
      events: ['sync.failed'],
      enabled: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      secret: 'whsec_test',
    };
    const sent = serve({
      'GET /developer/webhooks': { data: [] },
      'POST /developer/webhooks': { data: created },
    });
    renderApp(<Webhooks />);
    await userEvent.click(await screen.findByRole('button', { name: 'Add webhook' }));
    const dialog = within(screen.getByRole('dialog'));
    await userEvent.click(dialog.getByRole('button', { name: 'Add webhook' }));
    expect(dialog.getByText('Choose at least one')).toBeVisible();
    expect(dialog.getByText(/Enter a full address/)).toBeVisible();
    await userEvent.type(dialog.getByLabelText('Address'), created.url);
    await userEvent.click(dialog.getByLabelText('A sync fails'));
    await userEvent.click(dialog.getByRole('button', { name: 'Add webhook' }));
    expect(await screen.findByText('whsec_test')).toBeVisible();
    expect(sent[0]?.body).toEqual({ url: created.url, events: ['sync.failed'] });
    await userEvent.click(screen.getByRole('button', { name: 'I saved it' }));
    expect(screen.queryByText('whsec_test')).toBeNull();
  });

  it('are explained in the demo, without a request', () => {
    serve({});
    renderApp(<Webhooks />, { demoExpiresAt: '2030-01-01T00:00:00.000Z' });
    expect(screen.getByText('Not available in the demo')).toBeVisible();
  });
});
