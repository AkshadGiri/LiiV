import { localDate } from '@liiv/shared';
import { previousRange } from '../../src/modules/analytics/analytics.service';
import { currentStreak, longestStreak } from '../../src/modules/analytics/streaks';
import { DEMO_DAYS, generateDemoData } from '../../src/modules/demo/demo.generator';

describe('streaks', () => {
  const days = ['2026-02-26', '2026-02-27', '2026-02-28', '2026-03-01', '2026-03-05'];

  it('finds the longest run across a month boundary', () => {
    expect(longestStreak(days)).toBe(4);
    expect(longestStreak([])).toBe(0);
  });

  it('keeps a streak alive until the end of today', () => {
    expect(currentStreak(days, '2026-03-05')).toBe(1);
    expect(currentStreak(days, '2026-03-02')).toBe(4);
    expect(currentStreak(days, '2026-03-07')).toBe(0);
  });
});

it('compares with an equally long, adjacent period', () => {
  expect(previousRange({ from: '2026-03-01', to: '2026-03-07' })).toEqual({
    from: '2026-02-22',
    to: '2026-02-28',
  });
  expect(previousRange({ from: '2026-03-01', to: '2026-03-01' })).toEqual({
    from: '2026-02-28',
    to: '2026-02-28',
  });
});

describe('generateDemoData', () => {
  const now = new Date('2026-06-15T12:00:00Z');
  const data = generateDemoData('user', 'Asia/Tokyo', now);

  it('covers every category within the period and never the future', () => {
    expect(new Set(data.activities.map(({ category }) => category)).size).toBe(5);
    for (const { endedAt, sourceId } of data.activities) {
      expect(new Date(endedAt!).getTime()).toBeLessThanOrEqual(now.getTime());
      expect(sourceId).toBe('demo');
    }
    const days = new Set(
      data.activities.map(({ occurredAt }) => localDate(new Date(occurredAt), 'Asia/Tokyo')),
    );
    expect(days.size).toBeGreaterThan(DEMO_DAYS * 0.95);
  });

  it('gives every activity exactly one detail row', () => {
    const details = [
      data.coding,
      data.fitness,
      data.sleep,
      data.reading,
      data.focus,
      data.productivity,
    ].flatMap((rows) => rows.map(({ activityId }) => activityId));
    expect(details.sort()).toEqual(data.activities.map(({ id }) => id).sort());
  });

  it('never reads more pages than a book has', () => {
    for (const book of data.books) {
      const pages = data.reading
        .filter(({ bookId }) => bookId === book.id)
        .reduce((sum, { pagesRead }) => sum + pagesRead, 0);
      expect(pages).toBeLessThanOrEqual(book.totalPages!);
      expect(book.status === 'FINISHED').toBe(pages === book.totalPages);
    }
  });
});
