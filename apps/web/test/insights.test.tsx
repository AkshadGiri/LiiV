import type { Answer, Finding, Insights, InsightSettings, Report } from '@liiv/shared';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { InsightsContent } from '@/features/insights/insights-content';
import { apiError, renderApp } from './helpers';
import { url } from './setup';

const range = { from: '2026-03-02', to: '2026-03-08' };
const sources = [{ category: 'SLEEP' as const, name: 'Manual entry', records: 1234 }];
const link: Finding = {
  id: 'relationship-sleep-focus',
  kind: 'relationship',
  categories: ['SLEEP', 'PRODUCTIVITY'],
  title: 'More focus time on days with more sleep',
  detail: 'Based on 20 days.',
};
const answer: Answer = {
  id: 'a',
  question: 'How much did I sleep?',
  answer: 'Average sleep: 7h.\nNights recorded: 5.',
  range,
  sources,
  writtenBy: 'rules',
  model: null,
  modelRejected: false,
  createdAt: '2026-03-09T10:00:00.000Z',
};
const report: Report = {
  id: 'r',
  range,
  previousRange: { from: '2026-02-23', to: '2026-03-01' },
  findings: [link],
  sources,
  stats: [{ key: 'avgSleepMinutes', value: 420, previous: 400 }],
  summary: 'You added 5 records.',
  writtenBy: 'rules',
  model: null,
  modelRejected: false,
  createdAt: '2026-03-09T10:00:00.000Z',
};

interface State {
  findings?: Finding[];
  answers?: Answer[];
  reports?: Report[];
  settings?: InsightSettings;
  failWith?: string;
}

function serve(state: State) {
  const sent: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>((input, init = {}) => {
      const path = (input as string).replace('/api/insights', '').split('?')[0];
      const method = init.method ?? 'GET';
      if (method !== 'GET') sent.push(`${method} ${path} ${(init.body as string) ?? ''}`.trim());
      const respond = (data: unknown, status = 200) =>
        Promise.resolve(new Response(JSON.stringify(data), { status }));
      if (method === 'POST' && state.failWith) {
        return respond(apiError('CONFLICT', state.failWith), 409);
      }
      if (method === 'POST' && path === '/questions') state.answers = [answer];
      if (method === 'POST' && path === '/reports') state.reports = [report];
      if (method === 'DELETE') state.answers = [];
      if (method === 'PATCH') state.settings = { model: 'tiny', useModel: true };
      const insights: Insights = {
        range,
        previousRange: range,
        findings: state.findings ?? [],
        sources,
      };
      const data =
        path === '/questions'
          ? method === 'POST'
            ? answer
            : (state.answers ?? [])
          : path === '/reports'
            ? (state.reports ?? [])
            : path === '/settings'
              ? (state.settings ?? { model: null, useModel: false })
              : insights;
      return respond({ data, meta: { requestId: 'r' } });
    }),
  );
  return sent;
}

describe('findings', () => {
  it('names the period and sources, and says that a link is not a cause', async () => {
    serve({ findings: [link] });
    renderApp(<InsightsContent />);
    expect(await screen.findByText(link.title)).toBeVisible();
    expect(screen.getByText('Link, not a cause')).toBeVisible();
    expect(
      screen.getByText('2 Mar 2026 to 8 Mar 2026. Based on 1,234 records from Manual entry'),
    ).toBeVisible();
  });

  it('explains an empty period', async () => {
    serve({});
    renderApp(<InsightsContent />);
    expect(await screen.findByText('Nothing recorded in this period')).toBeVisible();
  });
});

describe('ask', () => {
  it('answers, says who wrote it, and clears the history after confirming', async () => {
    url.search = 'tab=ask';
    const sent = serve({});
    renderApp(<InsightsContent />);
    await userEvent.click(screen.getByRole('button', { name: 'Ask' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Ask a longer question');
    expect(sent).toHaveLength(0);
    expect(await screen.findByText(/No AI is used/)).toBeVisible();

    await userEvent.type(screen.getByLabelText('Ask about your records'), answer.question);
    await userEvent.click(screen.getByRole('button', { name: 'Ask' }));
    expect(await screen.findByText(/Average sleep: 7h/)).toBeVisible();
    expect(screen.getAllByRole('heading', { name: answer.question })).toHaveLength(1);
    expect(screen.getByText('Written by LiiV’s rules, without AI.')).toBeVisible();

    await userEvent.click(screen.getByRole('button', { name: 'Clear history' }));
    await userEvent.click(screen.getByRole('button', { name: 'Delete all' }));
    expect(await screen.findByLabelText('Ask about your records')).toBeVisible();
    expect(screen.queryByText(/Average sleep: 7h/)).toBeNull();
    expect(sent).toEqual([
      `POST /questions ${JSON.stringify({ question: answer.question })}`,
      'DELETE /questions',
    ]);
  });

  it('uses a local model only when switched on, and marks its text', async () => {
    url.search = 'tab=ask';
    const sent = serve({
      settings: { model: 'tiny', useModel: false },
      answers: [
        { ...answer, id: 'm', writtenBy: 'model', model: 'tiny' },
        { ...answer, id: 'x', modelRejected: true },
      ],
    });
    renderApp(<InsightsContent />);
    const toggle = await screen.findByRole('checkbox', { name: /Let the local model tiny/ });
    expect(toggle).not.toBeChecked();
    await userEvent.click(toggle);
    expect(sent).toEqual(['PATCH /settings {"useModel":true}']);
    expect(await screen.findByRole('checkbox', { checked: true })).toBeVisible();
    expect(screen.getByText(/Worded by the local model tiny/)).toBeVisible();
    expect(screen.getByText(/gave no answer that your records support/)).toBeVisible();
  });
});

describe('weekly report', () => {
  it('is written on request', async () => {
    url.search = 'tab=reports';
    serve({});
    renderApp(<InsightsContent />);
    await userEvent.click(await screen.findByRole('button', { name: /Write last week/ }));
    expect(await screen.findByText('You added 5 records.')).toBeVisible();
    expect(screen.getByText('7h')).toBeVisible();
    expect(screen.getByLabelText('Week')).toHaveDisplayValue('2 Mar 2026 to 8 Mar 2026');
  });
});
