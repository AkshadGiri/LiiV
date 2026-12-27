import {
  addDays,
  daysBetween,
  instantToWallClock,
  localDate,
  zonedTimeToInstant,
} from '@liiv/shared';

const instant = (wallClock: string, zone: string) =>
  zonedTimeToInstant(wallClock, zone).toISOString();

describe('calendar dates', () => {
  it('crosses months, leap days and daylight-saving changes', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(daysBetween('2026-03-01', '2026-04-01')).toBe(31);
  });

  it('gives the local day of an instant', () => {
    const late = new Date('2026-06-30T20:00:00Z');
    expect(localDate(late, 'Asia/Kolkata')).toBe('2026-07-01');
    expect(localDate(late, 'America/Los_Angeles')).toBe('2026-06-30');
  });
});

describe('zonedTimeToInstant', () => {
  it('applies the offset in force on that date', () => {
    expect(instant('2026-01-15T09:00', 'Europe/Paris')).toBe('2026-01-15T08:00:00.000Z');
    expect(instant('2026-07-15T09:00', 'Europe/Paris')).toBe('2026-07-15T07:00:00.000Z');
    expect(instant('2026-07-15T09:00', 'Asia/Kolkata')).toBe('2026-07-15T03:30:00.000Z');
    expect(instant('2026-07-15T09:00', 'Pacific/Kiritimati')).toBe('2026-07-14T19:00:00.000Z');
  });

  it('moves a skipped time forward and takes the first of a repeated time', () => {
    // New York skips 02:00-03:00 on 8 March and repeats 01:00-02:00 on 1 November 2026.
    expect(instant('2026-03-08T02:30', 'America/New_York')).toBe('2026-03-08T07:30:00.000Z');
    expect(instant('2026-11-01T01:30', 'America/New_York')).toBe('2026-11-01T05:30:00.000Z');
  });

  it('is reversed by instantToWallClock', () => {
    for (const zone of ['UTC', 'Asia/Kathmandu', 'America/St_Johns']) {
      const wallClock = '2026-10-20T23:45';
      expect(instantToWallClock(zonedTimeToInstant(wallClock, zone), zone)).toBe(wallClock);
    }
  });
});
