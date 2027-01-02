import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ActivityView } from '@/features/activity/activity-view';
import { mockRoutes, renderApp } from './helpers';
import { url } from './setup';

const meta = { requestId: 'r', pagination: { page: 1, pageSize: 25, total: 0 } };
const noActivities = { data: [], meta };
const emptyCalendar = { data: { days: [] }, meta };

function mockActivityApi() {
  return mockRoutes({
    '/analytics/calendar': emptyCalendar,
    '/activities': noActivities,
  });
}

describe('ActivityView type filter', () => {
  it('offers only the types belonging to the selected category', () => {
    mockActivityApi();
    url.search = 'category=PRODUCTIVITY';
    renderApp(<ActivityView />);

    const typeSelect = screen.getByLabelText('Type');
    const labels = within(typeSelect)
      .getAllByRole('option')
      .map((option) => option.textContent);

    expect(labels).toEqual([
      'All types',
      'Completed task',
      'Focus session',
      'Meeting',
      'Learning session',
    ]);
  });

  it('sends valid type filters with other query parameters and ignores invalid or mismatched ones', async () => {
    const fetch = mockActivityApi();
    const requested = () => fetch.mock.calls.map(([input]) => input as string);

    url.search = 'category=PRODUCTIVITY&type=MEETING&from=2026-03-01&to=2026-03-02&sort=oldest';
    const { unmount } = renderApp(<ActivityView />);
    await screen.findByText('No matching records.');
    expect(screen.getByLabelText('Type')).toHaveValue('MEETING');
    expect(requested()).toContain(
      '/api/activities?page=1&pageSize=25&sort=oldest&category=PRODUCTIVITY&type=MEETING&from=2026-03-01&to=2026-03-02',
    );
    unmount();

    fetch.mockClear();
    url.search = 'type=NOT_A_TYPE&search=notes';
    const second = renderApp(<ActivityView />);
    await screen.findByText('No matching records.');
    expect(screen.getByLabelText('Type')).toHaveValue('');
    expect(requested()).toContain('/api/activities?page=1&pageSize=25&sort=newest&search=notes');
    second.unmount();

    fetch.mockClear();
    url.search = 'category=CODING&type=MEETING';
    renderApp(<ActivityView />);
    await screen.findByText('No matching records.');
    expect(screen.getByLabelText('Type')).toHaveValue('');
    expect(requested().some((entry) => entry.includes('type=MEETING'))).toBe(false);
  });

  it('updates the URL on type change and clears type and page when category changes', async () => {
    mockActivityApi();
    const replaceState = vi.spyOn(window.history, 'replaceState');

    url.search = 'category=PRODUCTIVITY&type=MEETING&page=3';
    renderApp(<ActivityView />);

    await userEvent.selectOptions(screen.getByLabelText('Type'), 'FOCUS_SESSION');
    expect(replaceState).toHaveBeenLastCalledWith(
      null,
      '',
      '/overview?category=PRODUCTIVITY&type=FOCUS_SESSION',
    );

    await userEvent.selectOptions(screen.getByLabelText('Category'), 'CODING');
    expect(replaceState).toHaveBeenLastCalledWith(null, '', '/overview?category=CODING');
  });
});
