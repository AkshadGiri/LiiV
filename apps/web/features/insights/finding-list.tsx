import type { Answer, DateRange, Finding, InsightSource } from '@liiv/shared';
import { ArrowUpDown, CalendarCheck, CalendarDays, GitCompareArrows } from 'lucide-react';
import { CATEGORIES } from '@/lib/categories';
import { formatDay, formatNumber } from '@/lib/format';

const KINDS = {
  consistency: { label: 'Consistency', icon: CalendarCheck },
  change: { label: 'Change', icon: ArrowUpDown },
  pattern: { label: 'Pattern', icon: CalendarDays },
  relationship: { label: 'Link, not a cause', icon: GitCompareArrows },
} as const;

export function FindingList({ findings }: { findings: Finding[] }) {
  return (
    <ul className="rounded-lg border bg-surface shadow-panel">
      {findings.map(({ id, kind, categories, title, detail }) => {
        const { label, icon: Icon } = KINDS[kind];
        return (
          <li key={id} className="flex gap-3 border-t p-5 first:border-t-0">
            <Icon className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
            <div className="min-w-0">
              <p className="font-medium">{title}</p>
              <p className="mt-1 text-muted">{detail}</p>
              <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                <span>{label}</span>
                {kind !== 'consistency' &&
                  categories.map((category) => (
                    <span key={category} className="flex items-center gap-1.5">
                      <span
                        className="size-2 rounded-full"
                        style={{ background: CATEGORIES[category].color }}
                      />
                      {CATEGORIES[category].label}
                    </span>
                  ))}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

const day = (date: string) => formatDay(date, { day: 'numeric', month: 'short', year: 'numeric' });
export const formatRange = ({ from, to }: DateRange) =>
  from === to ? day(from) : `${day(from)} to ${day(to)}`;

/** The period and the origin of the records behind an insight. */
export function Sources({ range, sources }: { range: DateRange; sources: InsightSource[] }) {
  const names = new Map<string, number>();
  for (const { name, records } of sources) names.set(name, (names.get(name) ?? 0) + records);
  return (
    <p className="text-xs text-muted">
      {formatRange(range)}
      {names.size > 0 &&
        `. Based on ${[...names]
          .map(
            ([name, count]) =>
              `${formatNumber(count)} ${count === 1 ? 'record' : 'records'} from ${name}`,
          )
          .join(', ')}`}
    </p>
  );
}

/** Says who chose the words, so a model's text is never mistaken for LiiV's own. */
export function Writer({
  writtenBy,
  model,
  modelRejected,
}: Pick<Answer, 'writtenBy' | 'model' | 'modelRejected'>) {
  return (
    <p className="text-xs text-muted">
      {writtenBy === 'model'
        ? `Worded by the local model ${model} from numbers that LiiV calculated. It can still be wrong.`
        : modelRejected
          ? 'Written by LiiV’s rules, because the local model gave no answer that your records support.'
          : 'Written by LiiV’s rules, without AI.'}
    </p>
  );
}
