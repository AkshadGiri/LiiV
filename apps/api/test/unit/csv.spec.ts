import { IMPORT_FORMATS, importKindSchema } from '@liiv/shared';
import { CsvFileError, parseCsv } from '../../src/modules/imports/csv.parser';

const FITNESS = 'start,type,duration_minutes,distance_km,calories\n';

describe('parseCsv', () => {
  it.each(importKindSchema.options)('accepts the %s template', (kind) => {
    const { records, invalid } = parseCsv(kind, IMPORT_FORMATS[kind].example, 'UTC');
    expect(invalid).toBe(0);
    expect(records).toHaveLength(2);
  });

  it('reads local times, offsets, aliases, units, a BOM and semicolons', () => {
    const csv =
      '\uFEFFStart;Type;Duration Minutes;distance_km\n' +
      '2026-07-01 09:00;Running;30;5.25\n' +
      '2026-07-01T09:00:00Z;Pilates;40;\n';
    const { records } = parseCsv('fitness', csv, 'Europe/Paris');
    expect(records.map(({ startedAt }) => startedAt.toISOString())).toEqual([
      '2026-07-01T07:00:00.000Z',
      '2026-07-01T09:00:00.000Z',
    ]);
    expect(records.map(({ detail }) => detail.data)).toEqual([
      { workoutType: 'run', distanceMeters: 5250, calories: undefined },
      { workoutType: 'other', distanceMeters: undefined, calories: undefined },
    ]);
  });

  it('assigns a night to the day of waking up', () => {
    const csv = 'start,end\n2026-03-28 23:00,2026-03-29 07:00\n';
    const [night] = parseCsv('sleep', csv, 'Europe/Paris').records;
    // Clocks moved forward that night, so it had seven hours.
    expect(night).toMatchObject({
      durationMinutes: 420,
      occurredAt: new Date('2026-03-29T05:00:00Z'),
    });
  });

  it('reports the line and column of each invalid row and keeps the others', () => {
    const { records, invalid, errors } = parseCsv(
      'fitness',
      `${FITNESS}2026-02-30 10:00,run,30,,\n2026-01-01 10:00,run,abc,,\n2026-01-01 10:00,run,30,,\n` +
        '2999-01-01 10:00,run,30,,\n2026-01-01 10:00,run,,,\n',
      'UTC',
    );
    expect(records).toHaveLength(1);
    expect(invalid).toBe(4);
    expect(errors).toEqual([
      { row: 2, message: 'start: use the format 2026-01-05 07:30' },
      { row: 3, message: 'duration_minutes: "abc" is not a number' },
      { row: 5, message: 'start: must not be in the future' },
      { row: 6, message: 'duration_minutes: Enter a number' },
    ]);
  });

  it('gives stable IDs, and different ones to identical rows', () => {
    const row = '2026-01-01 10:00,run,30,,\n';
    const ids = (csv: string) =>
      parseCsv('fitness', csv, 'UTC').records.map(({ externalId }) => externalId);
    const [first, second] = ids(FITNESS + row + row);
    expect(first).not.toBe(second);
    expect(ids(FITNESS + row)).toEqual([first]);
  });

  it.each([
    ['no rows', FITNESS, /no rows/],
    ['missing columns', 'start,type\n2026-01-01,run\n', /Missing columns: duration_minutes/],
    ['broken quotes', `${FITNESS}"2026-01-01,run\n`, /not a readable CSV/],
    ['too many rows', FITNESS + 'x\n'.repeat(10_001), /more than 10000 rows/],
  ])('rejects a file with %s', (_name, csv, message) => {
    expect(() => parseCsv('fitness', csv, 'UTC')).toThrow(CsvFileError);
    expect(() => parseCsv('fitness', csv, 'UTC')).toThrow(message);
  });
});
