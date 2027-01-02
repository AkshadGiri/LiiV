
import type { Goal } from '@liiv/shared';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { GoalsSection } from '@/features/goals/goals-section';
import { mockRoutes, renderApp } from './helpers';

const meta = { requestId: 'r' };

const sampleGoal: Goal = {
  id: '00000000-0000-4000-8000-000000000001',
  category: 'READING',
  stat: 'pagesRead',
  target: 100,
  current: 45,
  weekStart: '2026-12-28',
  weekEnd: '2027-01-03',
  createdAt: '2026-12-28T00:00:00.000Z',
  updatedAt: '2026-12-28T00:00:00.000Z',
};

describe('GoalsSection', () => {
  it('renders an empty state and excludes non-additive categories like Sleep', async () => {
    mockRoutes({ '/goals': { data: [], meta } });
    renderApp(<GoalsSection />);

    expect(await screen.findByText('No weekly goals yet')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Set your first goal' }));

    const categorySelect = screen.getByLabelText('Category');
    expect(categorySelect).toBeVisible();
    expect(screen.queryByRole('option', { name: 'Sleep' })).toBeNull();
    expect(screen.getByRole('option', { name: 'Reading' })).toBeInTheDocument();
  });

  it('renders accessible progress bars and lets users create, update, and remove goals', async () => {
    let currentGoals: Goal[] = [sampleGoal];
    const fetchMock = vi.fn<typeof fetch>((input, init) => {
      const path = (input as string).replace(/^\/api/, '');
      const method = init?.method ?? 'GET';

      if (path === '/goals' && method === 'GET') {
        return Promise.resolve(
          new Response(JSON.stringify({ data: currentGoals, meta }), { status: 200 }),
        );
      }

      if (path === '/goals' && method === 'POST') {
        const created: Goal = {
          ...sampleGoal,
          id: '00000000-0000-4000-8000-000000000002',
          category: 'FITNESS',
          stat: 'activeMinutes',
          target: 150,
          current: 60,
        };
        currentGoals = [...currentGoals, created];

        return Promise.resolve(
          new Response(JSON.stringify({ data: created, meta }), { status: 201 }),
        );
      }

      if (path === `/goals/${sampleGoal.id}` && method === 'PATCH') {
        currentGoals = currentGoals.map((g) =>
          g.id === sampleGoal.id ? { ...g, target: 120 } : g,
        );

        return Promise.resolve(
          new Response(JSON.stringify({ data: currentGoals[0], meta }), { status: 200 }),
        );
      }

      if (path === `/goals/${sampleGoal.id}` && method === 'DELETE') {
        currentGoals = currentGoals.filter((g) => g.id !== sampleGoal.id);

        return Promise.resolve(
          new Response(JSON.stringify({ data: null, meta }), { status: 200 }),
        );
      }

      throw new Error(`Unexpected request: ${method} ${path}`);
    });

    vi.stubGlobal('fetch', fetchMock);

    renderApp(<GoalsSection />);

    const bar = await screen.findByRole('progressbar', { name: 'Pages read' });
    expect(bar).toHaveAttribute('max', '100');
    expect(bar).toHaveAttribute('value', '45');
    expect(screen.getByText('45 / 100')).toBeVisible();
    expect(screen.getByText('45%')).toBeVisible();

    await userEvent.click(screen.getByRole('button', { name: 'Add goal' }));
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'FITNESS');
    await userEvent.type(screen.getByLabelText('Weekly target (minutes)'), '150');
    await userEvent.click(screen.getByRole('button', { name: 'Save goal' }));

    await waitFor(() =>
      expect(screen.getByRole('progressbar', { name: 'Workout time' })).toBeInTheDocument(),
    );

    await userEvent.click(screen.getByRole('button', { name: 'Edit goal for Pages read' }));
    const editInput = screen.getByLabelText('New target (pages)');
    await userEvent.clear(editInput);
    await userEvent.type(editInput, '120');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.getByText('45 / 120')).toBeVisible());

    // First click should only display the confirmation button.
    await userEvent.click(screen.getByRole('button', { name: 'Delete goal for Pages read' }));

    expect(screen.getByRole('button', { name: 'Confirm delete' })).toBeVisible();
    expect(screen.getByRole('progressbar', { name: 'Pages read' })).toBeInTheDocument();

    // The first click must not send a DELETE request.
    expect(
      fetchMock.mock.calls.some(
        ([input, init]) =>
          (input as string).includes(`/goals/${sampleGoal.id}`) &&
          init?.method === 'DELETE',
      ),
    ).toBe(false);

    // Moving focus away should cancel the confirmation.
    await userEvent.click(screen.getByText('45 / 120'));

    expect(screen.queryByRole('button', { name: 'Confirm delete' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Delete goal for Pages read' })).toBeVisible();

    // A second attempt followed by confirmation should delete the goal.
    await userEvent.click(screen.getByRole('button', { name: 'Delete goal for Pages read' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm delete' }));

    await waitFor(() =>
      expect(screen.queryByRole('progressbar', { name: 'Pages read' })).toBeNull(),
    );

    expect(
      fetchMock.mock.calls.some(
        ([input, init]) =>
          (input as string).includes(`/goals/${sampleGoal.id}`) &&
          init?.method === 'DELETE',
      ),
    ).toBe(true);
  });
});
