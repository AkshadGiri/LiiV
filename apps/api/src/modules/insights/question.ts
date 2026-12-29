import {
  type ActivityCategory,
  addDays,
  type DateRange,
  lastFullWeek,
  MAX_RANGE_DAYS,
  type StatKey,
} from '@liiv/shared';
import type { Metric } from './findings';

export interface ParsedQuestion {
  range: DateRange;
  topic: 'stats' | 'relationship' | 'weekday' | 'breakdown' | 'summary' | 'unknown';
  stats: { category: ActivityCategory; key: StatKey }[];
  metrics: Metric[];
}

/** Words that name a statistic. Order matters: the more specific patterns come first. */
const TERMS: { words: RegExp; category: ActivityCategory; keys: StatKey[]; metric?: Metric }[] = [
  { words: /\bcommit/, category: 'CODING', keys: ['commits'], metric: 'commits' },
  { words: /\b(pull requests?|prs?)\b/, category: 'CODING', keys: ['pullRequests'] },
  { words: /\blines\b/, category: 'CODING', keys: ['linesChanged'] },
  {
    words: /\b(cod(e|ed|ing)|program(med|ming)?|repositor(y|ies)|repos?)\b/,
    category: 'CODING',
    keys: ['commits', 'activeDays'],
    metric: 'commits',
  },
  {
    words: /\b(distance|far|kilomet(er|re)s?|kms?)\b/,
    category: 'FITNESS',
    keys: ['distanceMeters'],
    metric: 'workouts',
  },
  { words: /\bcalories?\b/, category: 'FITNESS', keys: ['calories'], metric: 'workouts' },
  {
    words: /\b(work(ed|ing)? ?outs?|exercis\w*|fitness|train(ed|ing)?|gym|ran|runs?|running)\b/,
    category: 'FITNESS',
    keys: ['workouts', 'activeMinutes'],
    metric: 'workouts',
  },
  { words: /\bsleep quality\b/, category: 'SLEEP', keys: ['avgSleepQuality'], metric: 'sleep' },
  {
    words: /\b(sleep\w*|slept|nights?)\b/,
    category: 'SLEEP',
    keys: ['avgSleepMinutes', 'nights'],
    metric: 'sleep',
  },
  {
    words: /\b(read|reading|pages?|books?)\b/,
    category: 'READING',
    keys: ['pagesRead', 'readingMinutes'],
    metric: 'pages',
  },
  {
    words: /\b(focus\w*|deep work|concentrat\w*)\b/,
    category: 'PRODUCTIVITY',
    keys: ['focusMinutes'],
    metric: 'focus',
  },
  {
    words: /\b(tasks?|to-?dos?)\b/,
    category: 'PRODUCTIVITY',
    keys: ['tasksCompleted'],
    metric: 'tasks',
  },
  { words: /\bmeetings?\b/, category: 'PRODUCTIVITY', keys: ['meetingMinutes'] },
  { words: /\b(learn\w*|stud(y|ied|ying))\b/, category: 'PRODUCTIVITY', keys: ['learningMinutes'] },
  {
    words: /\bproductiv\w*\b/,
    category: 'PRODUCTIVITY',
    keys: ['focusMinutes', 'tasksCompleted'],
    metric: 'focus',
  },
];
const RELATES =
  /\b(affect\w*|impact\w*|influenc\w*|relat\w*|correlat\w*|connect\w*|link\w*|when i|on days|because|depend\w*|helps?)\b/;
const WEEKDAY = /\b(which|what|best|top) (week)?day\b|\bday of the week\b|\bweekdays?\b/;
const BREAKDOWN = /\b(which|what) (repo\w*|projects?|books?|workouts?|kinds?|types?)\b/;
const SUMMARY =
  /\b(how (am|was|were|did|is|have)|summar\w*|overview|doing|insights?|trends?|chang\w*|stands? out|recap)\b/;
const MAX_STATS = 4;

/** Finds what a question is about, without a language model. */
export function parseQuestion(question: string, today: string): ParsedQuestion {
  const text = question.toLowerCase().replaceAll('’', "'");
  const terms: typeof TERMS = [];
  for (const term of TERMS) {
    if (!term.words.test(text)) continue;
    // "sleep quality" also contains "sleep", which adds nothing new.
    if (term.category === 'SLEEP' && terms.some(({ category }) => category === 'SLEEP')) continue;
    terms.push(term);
  }
  const stats = terms.flatMap(({ category, keys }) => keys.map((key) => ({ category, key })));
  const unique = stats.filter(({ key }, index) => stats.findIndex((s) => s.key === key) === index);
  const metrics = [...new Set(terms.flatMap(({ metric }) => metric ?? []))];
  return {
    range: parsePeriod(text, today),
    topic: topicOf(text, unique.length, metrics.length),
    stats: unique.slice(0, MAX_STATS),
    metrics,
  };
}

function topicOf(text: string, stats: number, metrics: number): ParsedQuestion['topic'] {
  if (metrics >= 2 && RELATES.test(text)) return 'relationship';
  if (metrics >= 1 && WEEKDAY.test(text)) return 'weekday';
  if (stats >= 1 && BREAKDOWN.test(text)) return 'breakdown';
  if (stats >= 1) return 'stats';
  return SUMMARY.test(text) ? 'summary' : 'unknown';
}

const UNIT_DAYS: Record<string, number> = { day: 1, week: 7, month: 30, year: 365 };
const DEFAULT_DAYS = 30;
/** Links need more days than totals to be visible. */
const RELATIONSHIP_DAYS = 90;

function parsePeriod(text: string, today: string): DateRange {
  const last = (days: number): DateRange => ({
    from: addDays(today, 1 - Math.min(Math.max(days, 1), MAX_RANGE_DAYS)),
    to: today,
  });
  const span = /\b(?:last|past|previous) (\d{1,3}) (day|week|month|year)s?\b/.exec(text);
  if (span) return last(Number(span[1]) * UNIT_DAYS[span[2]!]!);
  if (/\byesterday\b/.test(text)) {
    return { from: addDays(today, -1), to: addDays(today, -1) };
  }
  if (/\btoday\b/.test(text)) return { from: today, to: today };
  if (/\b(last|previous) week\b/.test(text)) return lastFullWeek(today);
  if (/\bthis week\b/.test(text)) return { from: addDays(lastFullWeek(today).to, 1), to: today };
  const monthStart = `${today.slice(0, 8)}01`;
  if (/\bthis month\b/.test(text)) return { from: monthStart, to: today };
  if (/\b(last|previous) month\b/.test(text)) {
    const to = addDays(monthStart, -1);
    return { from: `${to.slice(0, 8)}01`, to };
  }
  if (/\bthis year\b/.test(text)) return { from: `${today.slice(0, 4)}-01-01`, to: today };
  if (/\b(last|past) year\b/.test(text)) return last(365);
  return last(RELATES.test(text) ? RELATIONSHIP_DAYS : DEFAULT_DAYS);
}
