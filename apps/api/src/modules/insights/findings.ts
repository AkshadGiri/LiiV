import {
  type ActivityCategory,
  type CategoryAnalytics,
  type DateRange,
  daysBetween,
  describeChange,
  type Finding,
  formatDay,
  formatDuration,
  formatNumber,
  type StatKey,
  STATS,
} from '@liiv/shared';
import { longestStreak } from '../analytics/streaks';

/** Values that can be compared day by day. Sleep belongs to the day of waking up. */
export const METRICS = {
  sleep: { label: 'sleep', category: 'SLEEP', format: formatDuration, more: 'More', less: 'Less' },
  workouts: {
    label: 'workout time',
    category: 'FITNESS',
    format: formatDuration,
    more: 'More',
    less: 'Less',
  },
  focus: {
    label: 'focus time',
    category: 'PRODUCTIVITY',
    format: formatDuration,
    more: 'More',
    less: 'Less',
  },
  tasks: {
    label: 'completed tasks',
    category: 'PRODUCTIVITY',
    format: formatNumber,
    more: 'More',
    less: 'Fewer',
  },
  commits: {
    label: 'commits',
    category: 'CODING',
    format: formatNumber,
    more: 'More',
    less: 'Fewer',
  },
  pages: {
    label: 'pages read',
    category: 'READING',
    format: formatNumber,
    more: 'More',
    less: 'Fewer',
  },
} as const satisfies Record<
  string,
  {
    label: string;
    category: ActivityCategory;
    format: (value: number) => string;
    more: string;
    less: string;
  }
>;
export type Metric = keyof typeof METRICS;
export const METRIC_KEYS = Object.keys(METRICS) as Metric[];

/** Only metrics that were recorded that day are present. Missing is not zero. */
export interface DayValues {
  date: string;
  values: Partial<Record<Metric, number>>;
}

export interface InsightData {
  range: DateRange;
  previousRange: DateRange;
  categories: CategoryAnalytics[];
  /** Days with any record in a readable category. */
  activeDays: string[];
  days: DayValues[];
  records: Partial<Record<ActivityCategory, { current: number; previous: number }>>;
}

const MIN_RECORDS = 3;
/** From one pull request to none is a drop of 100%, but no news. */
const MIN_COUNT = 5;
const MIN_CHANGE = 0.2;
/** Averages move less than totals, so smaller changes matter. */
const MIN_AVERAGE_CHANGE = 0.05;
const MAX_CHANGES = 5;
const MIN_PAIRED_DAYS = 14;
/** About a 1 in 100 chance of seeing a link this strong between unrelated values. */
const MIN_T = 3;
const MAX_RELATIONSHIPS = 3;
const MIN_PATTERN_DAYS = 28;
const MIN_WEEKDAY_SHARE = 0.25;

const shortDay = (date: string) =>
  formatDay(date, { day: 'numeric', month: 'short', year: 'numeric' });
export const describeRange = ({ from, to }: DateRange): string =>
  from === to ? shortDay(from) : `${shortDay(from)} to ${shortDay(to)}`;
const plural = (count: number, word: string) =>
  `${formatNumber(count)} ${word}${count === 1 ? '' : 's'}`;

export function buildFindings(data: InsightData): Finding[] {
  if (data.activeDays.length === 0) return [];
  return [consistency(data), ...changes(data), ...relationships(data.days), ...patterns(data)];
}

function consistency({ range, activeDays, categories }: InsightData): Finding {
  const total = daysBetween(range.from, range.to) + 1;
  return {
    id: 'consistency',
    kind: 'consistency',
    categories: categories.map(({ category }) => category),
    title: `Records on ${activeDays.length} of ${plural(total, 'day')}`,
    detail: `Your longest run was ${plural(longestStreak(activeDays), 'day')} in a row.`,
  };
}

const isAverage = (key: StatKey) => key === 'avgSleepMinutes' || key === 'avgSleepQuality';

function changes({ categories, records, previousRange }: InsightData): Finding[] {
  return categories
    .flatMap(({ category, stats }) => {
      const count = records[category];
      // A change between a handful of records says little.
      if (!count || count.current < MIN_RECORDS || count.previous < MIN_RECORDS) return [];
      return stats.flatMap(({ key, value, previous }) => {
        if (key === 'activeDays' || key === 'nights') return [];
        if (value === null || !previous) return [];
        const change = (value - previous) / previous;
        if (Math.abs(change) < (isAverage(key) ? MIN_AVERAGE_CHANGE : MIN_CHANGE)) return [];
        const { label, format } = STATS[key];
        if (!isAverage(key) && format === formatNumber && Math.max(value, previous) < MIN_COUNT) {
          return [];
        }
        const percent = formatNumber(Math.abs(change) * 100);
        const finding: Finding = {
          id: `change-${key}`,
          kind: 'change',
          categories: [category],
          title: `${label} ${change > 0 ? 'up' : 'down'} ${percent}%`,
          detail: `${format(value)}, compared with ${format(previous)} from ${describeRange(previousRange)}.`,
        };
        return [{ finding, size: Math.abs(change) }];
      });
    })
    .sort((a, b) => b.size - a.size)
    .slice(0, MAX_CHANGES)
    .map(({ finding }) => finding);
}

export interface Relationship {
  a: Metric;
  b: Metric;
  days: number;
  /** How far the link stands out from chance. Negative when one falls as the other rises. */
  t: number;
  median: number;
  averageAbove: number;
  averageOther: number;
}

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

export const pairedDays = (days: DayValues[], a: Metric, b: Metric): [number, number][] =>
  days.flatMap(({ values }) => {
    const [x, y] = [values[a], values[b]];
    return x === undefined || y === undefined ? [] : [[x, y] as [number, number]];
  });

/** Compares two metrics on the days that have both, or returns null when there is too little data. */
export function relate(days: DayValues[], a: Metric, b: Metric): Relationship | null {
  const pairs = pairedDays(days, a, b);
  if (pairs.length < MIN_PAIRED_DAYS) return null;
  const [meanX, meanY] = [mean(pairs.map(([x]) => x)), mean(pairs.map(([, y]) => y))];
  let [xy, xx, yy] = [0, 0, 0];
  for (const [x, y] of pairs) {
    xy += (x - meanX) * (y - meanY);
    xx += (x - meanX) ** 2;
    yy += (y - meanY) ** 2;
  }
  if (xx === 0 || yy === 0) return null;
  const r = xy / Math.sqrt(xx * yy);
  const sorted = pairs.map(([x]) => x).sort((x, y) => x - y);
  const middle = sorted.length / 2;
  const median = (sorted[Math.ceil(middle) - 1]! + sorted[Math.floor(middle)]!) / 2;
  const above = pairs.filter(([x]) => x > median);
  if (above.length === 0) return null;
  return {
    a,
    b,
    days: pairs.length,
    t: r * Math.sqrt((pairs.length - 2) / Math.max(1 - r * r, 1e-9)),
    median,
    averageAbove: mean(above.map(([, y]) => y)),
    averageOther: mean(pairs.filter(([x]) => x <= median).map(([, y]) => y)),
  };
}

/** Clear means unlikely to be chance, and visible in the averages that are shown. */
export const isClear = ({ t, averageAbove, averageOther }: Relationship): boolean =>
  Math.abs(t) >= MIN_T && Math.sign(averageAbove - averageOther) === Math.sign(t);

export function describeRelationship(link: Relationship): Finding {
  const [a, b] = [METRICS[link.a], METRICS[link.b]];
  return {
    id: `relationship-${link.a}-${link.b}`,
    kind: 'relationship',
    categories: [a.category, b.category],
    title: `${link.t > 0 ? b.more : b.less} ${b.label} on days with more ${a.label}`,
    detail:
      `On days above your median for ${a.label} (${a.format(link.median)}), ${b.label} averaged ` +
      `${b.format(link.averageAbove)}, compared with ${b.format(link.averageOther)} on other days. ` +
      `Based on ${link.days} days with both recorded. ` +
      'The two go together, which does not show that one causes the other.',
  };
}

function relationships(days: DayValues[]): Finding[] {
  return METRIC_KEYS.flatMap((a, index) =>
    METRIC_KEYS.slice(index + 1)
      .filter((b) => METRICS[a].category !== METRICS[b].category)
      .flatMap((b) => relate(days, a, b) ?? []),
  )
    .filter(isClear)
    .sort((x, y) => Math.abs(y.t) - Math.abs(x.t))
    .slice(0, MAX_RELATIONSHIPS)
    .map(describeRelationship);
}

const weekday = (date: string) => formatDay(date, { weekday: 'long' });

/** The weekday with the largest share of a metric's total, or null without data. */
export function topWeekday(
  days: DayValues[],
  metric: Metric,
): { day: string; total: number; share: number; recordedDays: number } | null {
  const totals = new Map<string, number>();
  let [sum, recordedDays] = [0, 0];
  for (const { date, values } of days) {
    const value = values[metric];
    if (value === undefined) continue;
    totals.set(weekday(date), (totals.get(weekday(date)) ?? 0) + value);
    sum += value;
    recordedDays++;
  }
  const [top] = [...totals].sort(([, x], [, y]) => y - x);
  return top ? { day: top[0], total: top[1], share: top[1] / sum, recordedDays } : null;
}

function patterns({ range, days }: InsightData): Finding[] {
  if (daysBetween(range.from, range.to) + 1 < MIN_PATTERN_DAYS) return [];
  // A share of all sleep per weekday means nothing: nights are recorded once a day.
  return METRIC_KEYS.filter((metric) => metric !== 'sleep').flatMap((metric) => {
    const top = topWeekday(days, metric);
    if (!top || top.recordedDays < MIN_PAIRED_DAYS || top.share < MIN_WEEKDAY_SHARE) return [];
    const { label, category, format } = METRICS[metric];
    return [
      {
        id: `pattern-${metric}`,
        kind: 'pattern' as const,
        categories: [category],
        title: `${top.day} is your top day for ${label}`,
        detail: `${top.day}s hold ${formatNumber(top.share * 100)}% of the total (${format(top.total)}).`,
      },
    ];
  });
}

/** One sentence per statistic, with the previous period when there is one. */
export function describeStat(
  { key, value, previous }: CategoryAnalytics['stats'][number],
  previousRange: DateRange,
): string {
  const { label, format } = STATS[key];
  if (value === null) return `${label}: nothing recorded.`;
  const change = describeChange(value, previous);
  if (previous === null || change === null) return `${label}: ${format(value)}.`;
  return `${label}: ${format(value)}. From ${describeRange(previousRange)} it was ${format(previous)} (${change}).`;
}
