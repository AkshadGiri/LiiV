import {
  ACTIVITY_CATEGORIES,
  type ActivityCategory,
  CATEGORY_LABELS,
  formatNumber,
  STATS,
  TYPE_LABELS,
  type ActivityType,
} from '@liiv/shared';
import {
  buildFindings,
  describeRelationship,
  describeStat,
  type InsightData,
  isClear,
  METRICS,
  pairedDays,
  relate,
  topWeekday,
} from './findings';
import type { ParsedQuestion } from './question';

interface Facts {
  /** The answer in LiiV's own words. */
  answer: string;
  /** What a language model may use instead. */
  facts: string[];
  /** Categories whose sources are named with the answer. */
  categories: ActivityCategory[];
}

const UNKNOWN =
  'I could not tell what this question is about. Try asking about commits, workouts, sleep, reading, ' +
  'focus time, tasks or meetings, for example “How much did I sleep last week?”';
const NOTHING = 'Nothing was recorded in this period.';
const MAX_FINDINGS = 4;

/** Answers a question from calculated results only. */
export function answerFacts(question: ParsedQuestion, data: InsightData): Facts {
  const all = [...ACTIVITY_CATEGORIES];
  const asked = [...new Set(question.stats.map(({ category }) => category))];
  const only = (lines: string[], categories: ActivityCategory[]): Facts => ({
    answer: lines.join('\n'),
    facts: lines,
    categories,
  });
  switch (question.topic) {
    case 'relationship':
      return only([relationshipAnswer(question, data)], asked);
    case 'weekday':
      return only([weekdayAnswer(question, data)], asked);
    case 'breakdown':
      return only(breakdownAnswer(asked[0]!, data), [asked[0]!]);
    case 'stats':
      return only(
        question.stats.map(({ category, key }) => {
          const stats = data.categories.find((item) => item.category === category)?.stats;
          const stat = stats?.find((item) => item.key === key);
          return stat && data.records[category]?.current
            ? describeStat(stat, data.previousRange)
            : `${STATS[key].label}: nothing recorded in this period.`;
        }),
        asked,
      );
    case 'summary':
    case 'unknown': {
      const findings = buildFindings(data).map(({ title, detail }) => `${title}. ${detail}`);
      const stats = data.categories
        .filter(({ category }) => data.records[category]?.current)
        .flatMap((item) => item.stats.map((stat) => describeStat(stat, data.previousRange)));
      const facts = findings.length > 0 ? [...findings, ...stats] : [NOTHING];
      if (question.topic === 'unknown') return { answer: UNKNOWN, facts, categories: [] };
      return { answer: facts.slice(0, MAX_FINDINGS).join('\n'), facts, categories: all };
    }
  }
}

function relationshipAnswer({ metrics }: ParsedQuestion, { days }: InsightData): string {
  const [a, b] = metrics as [keyof typeof METRICS, keyof typeof METRICS];
  // Sleep comes before the day's activities, so it is always the one that days are split by.
  const [first, second] = b === 'sleep' ? [b, a] : [a, b];
  const names = `${METRICS[first].label} and ${METRICS[second].label}`;
  const link = relate(days, first, second);
  if (!link) {
    const count = pairedDays(days, first, second).length;
    return `There is not enough to compare ${names}: ${count} days have both recorded, and at least 14 days with varying values are needed.`;
  }
  if (isClear(link)) {
    const { title, detail } = describeRelationship(link);
    return `${title}. ${detail}`;
  }
  return `There is no clear link between ${names} on the ${link.days} days with both recorded.`;
}

function weekdayAnswer({ metrics }: ParsedQuestion, { days }: InsightData): string {
  const metric = metrics[0]!;
  const { label, format } = METRICS[metric];
  if (metric === 'sleep') return longestSleep(days);
  const top = topWeekday(days, metric);
  if (!top) return `No ${label} recorded in this period.`;
  return `${top.day} is your top day for ${label}, with ${format(top.total)} (${formatNumber(top.share * 100)}% of the total).`;
}

function longestSleep(days: InsightData['days']): string {
  const nights = days.filter(({ values }) => values.sleep !== undefined);
  const [best] = nights.sort((x, y) => y.values.sleep! - x.values.sleep!);
  if (!best) return 'No sleep recorded in this period.';
  const day = new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeZone: 'UTC' }).format(
    new Date(`${best.date}T00:00:00Z`),
  );
  return `Your longest sleep was ${METRICS.sleep.format(best.values.sleep!)}, waking up on ${day}.`;
}

const BREAKDOWNS: Record<ActivityCategory, { title: string; format: (value: number) => string }> = {
  CODING: { title: 'Commits per repository', format: formatNumber },
  FITNESS: { title: 'Time per workout type', format: METRICS.workouts.format },
  SLEEP: { title: 'Average sleep per weekday', format: METRICS.sleep.format },
  READING: { title: 'Pages per book', format: formatNumber },
  PRODUCTIVITY: { title: 'Time per kind of work', format: METRICS.focus.format },
};

function breakdownAnswer(category: ActivityCategory, { categories }: InsightData): string[] {
  const rows = categories.find((item) => item.category === category)?.breakdown ?? [];
  if (rows.length === 0) return [`${CATEGORY_LABELS[category]}: nothing recorded in this period.`];
  const { title, format } = BREAKDOWNS[category];
  return [
    `${title}:`,
    ...rows
      .slice(0, 5)
      .map(
        ({ label, value }) => `${TYPE_LABELS[label as ActivityType] ?? label}: ${format(value)}`,
      ),
  ];
}
