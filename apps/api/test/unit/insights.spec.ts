import { addDays, type CategoryAnalytics, lastFullWeek } from '@liiv/shared';
import { answerFacts } from '../../src/modules/insights/answer';
import {
  buildFindings,
  type DayValues,
  type InsightData,
  isClear,
  relate,
} from '../../src/modules/insights/findings';
import { isSupported } from '../../src/modules/insights/language-model';
import { parseQuestion } from '../../src/modules/insights/question';

const TODAY = '2026-03-11'; // A Wednesday.
const START = '2026-02-02'; // A Monday.

const daysWith = (values: DayValues['values'][]): DayValues[] =>
  values.map((value, index) => ({ date: addDays(START, index), values: value }));

function dataWith(overrides: Partial<InsightData> = {}): InsightData {
  const range = { from: START, to: addDays(START, 27) };
  const previousRange = { from: addDays(START, -28), to: addDays(START, -1) };
  const coding: CategoryAnalytics = {
    range,
    previousRange,
    category: 'CODING',
    granularity: 'month',
    stats: [
      { key: 'commits', value: 30, previous: 20 },
      { key: 'activeDays', value: 9, previous: 3 },
      { key: 'pullRequests', value: 11, previous: 10 },
      { key: 'linesChanged', value: null, previous: 400 },
    ],
    series: [],
    breakdown: [{ label: 'atlas', value: 30 }],
  };
  return {
    range,
    previousRange,
    categories: [coding],
    activeDays: [START, addDays(START, 1), addDays(START, 5)],
    days: [],
    records: { CODING: { current: 41, previous: 30 } },
    ...overrides,
  };
}

describe('findings', () => {
  it('reports notable changes with both numbers and the period', () => {
    const findings = buildFindings(dataWith());
    expect(findings.map(({ id }) => id)).toEqual(['consistency', 'change-commits']);
    expect(findings[0]).toMatchObject({
      title: 'Records on 3 of 28 days',
      detail: 'Your longest run was 2 days in a row.',
    });
    expect(findings[1]).toMatchObject({
      title: 'Commits up 50%',
      detail: '30, compared with 20 from 5 Jan 2026 to 1 Feb 2026.',
    });
  });

  it('says nothing about a handful of records or an empty period', () => {
    const few = dataWith({ records: { CODING: { current: 2, previous: 30 } } });
    expect(buildFindings(few).map(({ id }) => id)).toEqual(['consistency']);
    expect(buildFindings(dataWith({ activeDays: [] }))).toEqual([]);
  });

  it('ignores small counts, such as one pull request fewer', () => {
    const data = dataWith();
    data.categories[0]!.stats = [
      { key: 'pullRequests', value: 0, previous: 1 },
      { key: 'commits', value: 5, previous: 3 },
    ];
    expect(buildFindings(data).map(({ id }) => id)).toEqual(['consistency', 'change-commits']);
  });

  it('finds a link between days, without calling it a cause', () => {
    const days = daysWith(
      Array.from({ length: 28 }, (_, i) => ({
        sleep: 400 + (i % 7) * 15,
        focus: 60 + (i % 7) * 10 + (i % 3) * 4,
      })),
    );
    const link = buildFindings(dataWith({ days })).find(({ kind }) => kind === 'relationship');
    expect(link?.title).toBe('More focus time on days with more sleep');
    expect(link?.detail).toContain('Based on 28 days with both recorded');
    expect(link?.detail).toContain('does not show that one causes the other');
  });

  it('needs 14 days with both, and ignores days where one is missing', () => {
    const paired = Array.from({ length: 13 }, (_, i) => ({ sleep: 400 + i, focus: 50 + i }));
    const alone = Array.from({ length: 30 }, () => ({ sleep: 420 }));
    expect(relate(daysWith([...paired, ...alone]), 'sleep', 'focus')).toBeNull();
    const constant = Array.from({ length: 20 }, (_, i) => ({ sleep: 420, focus: i + 1 }));
    expect(relate(daysWith(constant), 'sleep', 'focus')).toBeNull();
  });

  it('rarely reports links between unrelated values', () => {
    let state = 7;
    const random = () => (state = (state * 48_271) % 2_147_483_647) / 2_147_483_647;
    const clear = Array.from({ length: 1000 }, () => {
      const values = Array.from({ length: 40 }, () => ({ sleep: random(), focus: random() }));
      return relate(daysWith(values), 'sleep', 'focus')!;
    }).filter(isClear).length;
    expect(clear).toBeLessThan(15);
  });

  it('names the top weekday only when it stands out', () => {
    const weekly = (top: number) =>
      daysWith(Array.from({ length: 28 }, (_, i) => ({ commits: i % 7 === 1 ? top : 2 })));
    const pattern = buildFindings(dataWith({ days: weekly(8) })).find(
      ({ kind }) => kind === 'pattern',
    );
    expect(pattern).toMatchObject({
      title: 'Tuesday is your top day for commits',
      detail: 'Tuesdays hold 40% of the total (32).',
    });
    const even = buildFindings(dataWith({ days: weekly(2) }));
    expect(even.some(({ kind }) => kind === 'pattern')).toBe(false);
  });
});

describe('questions', () => {
  const parse = (question: string) => parseQuestion(question, TODAY);

  it.each([
    ['today', TODAY, TODAY],
    ['yesterday', '2026-03-10', '2026-03-10'],
    ['this week', '2026-03-09', TODAY],
    ['last week', '2026-03-02', '2026-03-08'],
    ['this month', '2026-03-01', TODAY],
    ['last month', '2026-02-01', '2026-02-28'],
    ['this year', '2026-01-01', TODAY],
    ['in the last 2 weeks', '2026-02-26', TODAY],
    ['in the past 99 years', addDays(TODAY, -365), TODAY],
    ['in total', '2026-02-10', TODAY],
  ])('understands %s', (words, from, to) => {
    expect(parse(`How many commits ${words}?`).range).toEqual({ from, to });
  });

  it('starts weeks on Monday, also on a Sunday and a Monday', () => {
    expect(lastFullWeek('2026-03-08')).toEqual({ from: '2026-02-23', to: '2026-03-01' });
    expect(lastFullWeek('2026-03-09')).toEqual({ from: '2026-03-02', to: '2026-03-08' });
  });

  it.each([
    ['How much did I sleep last week?', 'stats', ['avgSleepMinutes', 'nights']],
    ['What was my sleep quality?', 'stats', ['avgSleepQuality']],
    ['How far did I run?', 'stats', ['distanceMeters', 'workouts', 'activeMinutes']],
    ['Does my sleep affect my focus?', 'relationship', undefined],
    ['Which day do I commit most?', 'weekday', undefined],
    ['Which repository did I work on?', 'breakdown', undefined],
    ['How am I doing?', 'summary', []],
    ['What is the capital of France?', 'unknown', []],
  ])('%s is about %s', (question, topic, stats) => {
    const parsed = parse(question);
    expect(parsed.topic).toBe(topic);
    if (stats) expect(parsed.stats.map(({ key }) => key)).toEqual(stats);
  });

  it('answers from the data, and admits what it does not know', () => {
    const answer = (question: string, data = dataWith()) => answerFacts(parse(question), data);
    expect(answer('How many commits?').answer).toBe(
      'Commits: 30. From 5 Jan 2026 to 1 Feb 2026 it was 20 (+50%).',
    );
    expect(answer('Which repo?').answer).toBe('Commits per repository:\natlas: 30');
    expect(answer('How much did I sleep?').answer).toContain('nothing recorded in this period');
    expect(answer('Is sleep linked to focus?').answer).toContain('not enough to compare');
    const unknown = answer('What is the capital of France?');
    expect(unknown.answer).toContain('could not tell');
    expect(unknown.categories).toEqual([]);
  });
});

describe('text from a language model', () => {
  const facts = 'Commits: 1,250. From 5 Jan 2026 to 1 Feb 2026 it was 20 (+50%).';
  it.each([
    ['You made 1250 commits, up 50%.', true],
    ['You were busy.', true],
    ['You made 1,251 commits.', false],
    ['That is 62.5 times as many.', false],
    ['You made 20 commits because you slept well.', false],
    ['More sleep leads to more commits.', false],
  ])('%s → %s', (text, supported) => {
    expect(isSupported(text, facts)).toBe(supported);
  });
});
