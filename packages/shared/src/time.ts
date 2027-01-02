/** Calendar dates are `YYYY-MM-DD` strings; instants are `Date` objects. */

const DAY_MS = 86_400_000;
const MAX_FORMATTERS = 100;

/** Creating a formatter is far slower than using one, so each timezone's formatter is reused. */
function formatterFactory(locale: string, options: Intl.DateTimeFormatOptions) {
  const formatters = new Map<string, Intl.DateTimeFormat>();
  return (timeZone: string): Intl.DateTimeFormat => {
    let formatter = formatters.get(timeZone);
    if (!formatter) {
      if (formatters.size >= MAX_FORMATTERS) formatters.clear();
      formatter = new Intl.DateTimeFormat(locale, { ...options, timeZone });
      formatters.set(timeZone, formatter);
    }
    return formatter;
  };
}

// The en-CA locale formats dates as YYYY-MM-DD.
const dateFormatter = formatterFactory('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const partsFormatter = formatterFactory('en-US', {
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
});

/** The calendar date of an instant in a timezone. */
export function localDate(instant: Date, timeZone: string): string {
  return dateFormatter(timeZone).format(instant);
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Monday to Sunday of the week that includes `today`. */
export function currentWeek(today: string): { from: string; to: string } {
  const daysSinceMonday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
  const from = addDays(today, -daysSinceMonday);
  return { from, to: addDays(from, 6) };
}

/** Monday to Sunday of the last week that has ended. */
export function lastFullWeek(today: string): { from: string; to: string } {
  const daysSinceMonday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
  const from = addDays(today, -daysSinceMonday - 7);
  return { from, to: addDays(from, 6) };
}

/** Whole days from one calendar date to another. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

function offsetMs(instant: number, timeZone: string): number {
  const parts = Object.fromEntries(
    partsFormatter(timeZone)
      .formatToParts(new Date(instant))
      .map(({ type, value }) => [type, Number(value)]),
  ) as Record<'year' | 'month' | 'day' | 'hour' | 'minute' | 'second', number>;
  const { year, month, day, hour, minute, second } = parts;
  return Date.UTC(year, month - 1, day, hour, minute, second) - Math.floor(instant / 1000) * 1000;
}

/**
 * Converts a wall-clock time (`YYYY-MM-DDTHH:mm`) in a timezone to an instant. A time skipped by a
 * daylight-saving change moves forward; a repeated time resolves to its first occurrence.
 */
export function zonedTimeToInstant(wallClock: string, timeZone: string): Date {
  const asUtc = Date.parse(`${wallClock}Z`);
  // The offsets a day either side cover both sides of any transition.
  const before = asUtc - offsetMs(asUtc - DAY_MS, timeZone);
  const after = asUtc - offsetMs(asUtc + DAY_MS, timeZone);
  const matches = [before, after].filter((t) => t + offsetMs(t, timeZone) === asUtc);
  return new Date(matches.length > 0 ? Math.min(...matches) : before);
}

/** Formats an instant as a value for `<input type="datetime-local">` in a timezone. */
export function instantToWallClock(instant: Date, timeZone: string): string {
  return new Date(instant.getTime() + offsetMs(instant.getTime(), timeZone))
    .toISOString()
    .slice(0, 16);
}
