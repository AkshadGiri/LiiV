import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ActivityItem, CategoryAnalytics, Overview } from '@liiv/shared';
import { describe, expect, it } from 'vitest';
import { CategoryView } from '@/features/analytics/category-view';
import { parseEntry } from '@/features/activity/entry-form';
import { OverviewContent } from '@/features/overview/overview-content';
import { describeChange } from '@/lib/stats';
import { apiError, mockApi, mockRoutes, renderApp } from './helpers';
import { url } from './setup';

const range = { from: '2026-03-01', to: '2026-03-02' };
const meta = { requestId: 'r', pagination: { page: 1, pageSize: 25, total: 0 } };
const noActivities = { data: [], meta };
const noGoals = { data: [], meta };
const noIntegrations = { data: [], meta };

const overview: Overview = {
  range,
  previousRange: { from: '2026-02-27', to: '2026-02-28' },
  totalActivities: { value: 3, previous: 2 },
  consistency: { activeDays: 1, totalDays: 2, currentStreak: 1, longestStreak: 1 },
  highlights: [
    { key: 'commits', value: 3, previous: 2 },
    { key: 'activeMinutes', value: 0, previous: 0 },
    { key: 'avgSleepMinutes', value: null, previous: null },
    { key: 'pagesRead', value: 0, previous: 0 },
    { key: 'focusMinutes', value: 95, previous: 190 },
  ],
  daily: [
    {
      date: '2026-03-01',
      counts: { CODING: 3, FITNESS: 0, SLEEP: 0, READING: 0, PRODUCTIVITY: 0 },
    },
    {
      date: '2026-03-02',
      counts: { CODING: 0, FITNESS: 0, SLEEP: 0, READING: 0, PRODUCTIVITY: 0 },
    },
  ],
};

describe('OverviewContent', () => {
  it('shows a dash for missing data, which differs from zero', async () => {
    mockRoutes({
      '/analytics/overview': { data: overview, meta },
      '/activities': noActivities,
      '/goals': noGoals,
      '/integrations': noIntegrations,
    });
    renderApp(<OverviewContent />);
    const sleep = (await screen.findByText('Average sleep')).closest('div');
    expect(within(sleep!).getByText('–')).toBeVisible();
    const focus = screen.getByText('Focus time').closest('div');
    expect(within(focus!).getByText('1h 35m')).toBeVisible();
    expect(focus).toHaveTextContent('−50% vs previous period');
  });

  it('explains an empty period', async () => {
    const empty = { ...overview, totalActivities: { value: 0, previous: 0 } };
    mockRoutes({
      '/analytics/overview': { data: empty, meta },
      '/activities': noActivities,
      '/goals': noGoals,
      '/integrations': noIntegrations,
    });
    renderApp(<OverviewContent />);
    expect(await screen.findByText('Nothing recorded in this period')).toBeVisible();
  });

  it('offers a retry when loading fails', async () => {
    mockApi(500, apiError('INTERNAL_ERROR', 'Something went wrong on our side.'));
    renderApp(<OverviewContent />);
    // The charts, goals, the recent list and the sources load, and fail, independently.
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: 'Try again' })).toHaveLength(4),
    );
  });

  it('asks to confirm the email only when needed', () => {
    mockRoutes({
      '/analytics/overview': { data: overview, meta },
      '/activities': noActivities,
      '/goals': noGoals,
      '/integrations': noIntegrations,
    });
    const { unmount } = renderApp(<OverviewContent />);
    expect(screen.queryByRole('button', { name: 'Resend link' })).toBeNull();
    unmount();
    renderApp(<OverviewContent />, { emailVerified: false });
    expect(screen.getByRole('button', { name: 'Resend link' })).toBeVisible();
  });

  it('uses the range in the URL and ignores an invalid one', async () => {
    const fetch = mockRoutes({
      '/analytics/overview': { data: overview, meta },
      '/activities': noActivities,
      '/goals': noGoals,
      '/integrations': noIntegrations,
    });
    const requested = () => fetch.mock.calls.map(([input]) => input as string);
    url.search = 'from=2026-03-01&to=2026-03-02';
    const { unmount } = renderApp(<OverviewContent />);
    await screen.findByText('Average sleep');
    expect(requested()).toContain('/api/analytics/overview?from=2026-03-01&to=2026-03-02');
    unmount();
    url.search = 'from=2026-03-09&to=oops';
    renderApp(<OverviewContent />);
    expect(screen.getByLabelText('Date range')).toHaveValue('30');
  });
});

describe('CategoryView', () => {
  const sleep: CategoryAnalytics = {
    range,
    previousRange: overview.previousRange,
    category: 'SLEEP',
    granularity: 'day',
    stats: [{ key: 'avgSleepMinutes', value: 450, previous: null }],
    series: [
      { start: '2026-03-01', count: 1, minutes: 450, quantity: 4, activeDays: 1 },
      { start: '2026-03-02', count: 0, minutes: 0, quantity: 0, activeDays: 0 },
    ],
    breakdown: [{ label: 'Sunday', value: 450 }],
  };

  it('offers chart values as a table and does not plot missing nights as zero', async () => {
    mockRoutes({
      '/analytics/categories/SLEEP': { data: sleep, meta },
      '/activities': noActivities,
    });
    renderApp(<CategoryView category="SLEEP" />);
    await userEvent.click(await screen.findByText('View as table'));
    expect(screen.getByRole('row', { name: '1 Mar 7h 30m' })).toBeVisible();
    expect(screen.getByRole('row', { name: '2 Mar No data' })).toBeVisible();
  });

  it('only offers to delete manual entries', async () => {
    const activity = (id: string, sourceId: string): ActivityItem => ({
      id,
      type: 'SLEEP',
      category: 'SLEEP',
      title: `Night ${id}`,
      url: null,
      source: { id: sourceId, name: sourceId, isSimulated: sourceId === 'demo' },
      occurredAt: '2026-03-01T06:00:00Z',
      startedAt: null,
      endedAt: null,
      durationMinutes: 450,
      details: { quality: 4 },
    });
    const data = [activity('a', 'manual'), activity('b', 'demo')];
    mockRoutes({
      '/analytics/categories/SLEEP': { data: sleep, meta },
      '/activities': { data, meta: { ...meta, pagination: { page: 1, pageSize: 25, total: 2 } } },
    });
    renderApp(<CategoryView category="SLEEP" />);
    expect(await screen.findByRole('button', { name: 'Delete Night a' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Delete Night b' })).toBeNull();
  });
});

describe('parseEntry', () => {
  const form = (values: Record<string, string>) => {
    const data = new FormData();
    for (const [key, value] of Object.entries(values)) data.set(key, value);
    return data;
  };

  it('converts local times and units', () => {
    const values = {
      startedAt: '2026-07-01T09:00',
      workoutType: 'run',
      durationMinutes: '30',
      distanceKm: '5.25',
    };
    expect(parseEntry('WORKOUT', form(values), 'Europe/Paris')).toEqual({
      ok: true,
      input: {
        type: 'WORKOUT',
        startedAt: '2026-07-01T07:00:00.000Z',
        durationMinutes: 30,
        workoutType: 'run',
        distanceMeters: 5250,
      },
    });
  });

  it('measures sleep in real time across a daylight-saving change', () => {
    const night = { startedAt: '2026-03-28T23:00', endedAt: '2026-03-29T07:00' };
    expect(parseEntry('SLEEP', form(night), 'Europe/Paris')).toMatchObject({
      ok: true,
      input: { durationMinutes: 420 },
    });
    const reversed = { startedAt: night.endedAt, endedAt: night.startedAt };
    expect(parseEntry('SLEEP', form(reversed), 'Europe/Paris')).toMatchObject({
      ok: false,
      errors: { endedAt: expect.any(String) as string },
    });
  });

  it('reports errors by field', () => {
    const result = parseEntry('READING_SESSION', form({ startedAt: '2026-07-01T09:00' }), 'UTC');
    expect(result).toMatchObject({ ok: false });
    expect(Object.keys((result as { errors: object }).errors).sort()).toEqual([
      'bookTitle',
      'pagesRead',
    ]);
  });
});

it('describes change only when there is something to compare', () => {
  expect(describeChange(12, 10)).toBe('+20%');
  expect(describeChange(10, 10)).toBe('No change');
  expect(describeChange(5, 0)).toBeNull();
  expect(describeChange(null, 5)).toBeNull();
});
