import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { ActivityTimeline } from '../features/activity/activity-timeline';
import { renderApp, apiError } from './helpers';
import { url } from './setup';

const serveActivities = (items: unknown[] = [], total: number = items.length) => {
  return vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>((input) => {
      const path = (input as string).replace('/api', '');
      if (path.startsWith('/activities')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ data: items, meta: { pagination: { page: 1, pageSize: 25, total } } }),
            { status: 200 },
          ),
        );
      }
      if (path === '/account') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: {
                id: '1',
                email: 'test@example.com',
                emailVerified: true,
                hasPassword: true,
                displayName: 'Test',
                timezone: 'Europe/Paris',
                createdAt: '2026-01-01T00:00:00Z',
                linkedProviders: [],
              },
              meta: { requestId: 'r' },
            }),
            { status: 200 },
          ),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify(apiError('NOT_FOUND', 'Not found')), { status: 404 }),
      );
    }),
  );
};

describe('ActivityTimeline', () => {
  it('shows correct empty state for search', async () => {
    url.search = '';
    serveActivities([], 0);
    renderApp(<ActivityTimeline search="test" />);

    await waitFor(() => {
      expect(screen.getByText('No matching records.')).toBeVisible();
      expect(screen.getByText('Try another search word.')).toBeVisible();
    });
  });

  it('shows correct empty state for date range', async () => {
    url.search = '';
    serveActivities([], 0);
    renderApp(<ActivityTimeline range={{ from: '2026-01-01', to: '2026-01-30' }} />);

    await waitFor(() => {
      expect(screen.getByText('No matching records.')).toBeVisible();
      expect(screen.getByText('Try a longer period.')).toBeVisible();
    });
  });

  it('does not display suggestions for category-only filters', async () => {
    url.search = '';
    serveActivities([], 0);
    renderApp(<ActivityTimeline category={['CODING']} />);

    await waitFor(() => {
      expect(screen.getByText('No matching records.')).toBeVisible();
      expect(screen.queryByText('Try another search word.')).not.toBeInTheDocument();
      expect(screen.queryByText('Try a longer period.')).not.toBeInTheDocument();
    });
  });

  it('does not show empty state when records exist', async () => {
    url.search = '';
    serveActivities(
      [{ id: '1', occurredAt: '2026-01-01T00:00:00Z', title: 'Test', type: 'OTHER' }],
      1,
    );
    renderApp(<ActivityTimeline />);

    await waitFor(() => {
      expect(screen.queryByText('No matching records.')).not.toBeInTheDocument();
      expect(screen.queryByText('Try a longer period.')).not.toBeInTheDocument();
    });
  });
});
