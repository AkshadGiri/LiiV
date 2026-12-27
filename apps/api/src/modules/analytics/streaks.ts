import { addDays } from '@liiv/shared';

/** The longest run of consecutive dates. Expects ascending, unique dates. */
export function longestStreak(days: string[]): number {
  let longest = 0;
  let run = 0;
  let previous: string | undefined;
  for (const day of days) {
    run = previous !== undefined && addDays(previous, 1) === day ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day;
  }
  return longest;
}

/** The run ending today. Today may still be empty, so a run ending yesterday also counts. */
export function currentStreak(days: string[], today: string): number {
  const active = new Set(days);
  let day = active.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (active.has(day)) {
    streak += 1;
    day = addDays(day, -1);
  }
  return streak;
}
