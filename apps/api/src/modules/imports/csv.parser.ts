import { createHash } from 'node:crypto';
import {
  type CreateActivityInput,
  IMPORT_FORMATS,
  IMPORT_MAX_ROWS,
  type ImportKind,
  WORKOUT_TYPES,
  zonedTimeToInstant,
} from '@liiv/shared';
import { parse } from 'csv-parse/sync';
import { type ActivityRecord, toRecord } from '../activities/activity.records';
import { entrySchema } from '../activities/entry.schema';

const MAX_REPORTED_ERRORS = 50;

/** The file as a whole cannot be read. The message is shown to the user. */
export class CsvFileError extends Error {}

export interface ParsedCsv {
  records: ActivityRecord[];
  invalid: number;
  errors: { row: number; message: string }[];
}

type Row = Record<string, string>;
class RowError extends Error {}

/** Converts a CSV file to records. Times without an offset are local to `timezone`. */
export function parseCsv(kind: ImportKind, content: string, timezone: string): ParsedCsv {
  const rows = readRows(kind, content);
  const result: ParsedCsv = { records: [], invalid: 0, errors: [] };
  const seen = new Map<string, number>();
  rows.forEach(({ record, info }) => {
    try {
      const input = CONVERTERS[kind](record, timezone);
      const parsed = entrySchema.safeParse(input);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        throw new RowError(`${COLUMN[String(issue?.path[0])] ?? 'Row'}: ${issue?.message}`);
      }
      // The ID comes from the content, so importing the same file again changes nothing.
      // Identical rows within one file are separate records and get different numbers.
      const hash = createHash('sha256').update(JSON.stringify(parsed.data)).digest('base64url');
      const occurrence = (seen.get(hash) ?? 0) + 1;
      seen.set(hash, occurrence);
      result.records.push(toRecord(parsed.data, `${kind}:${hash}:${occurrence}`));
    } catch (error) {
      if (!(error instanceof RowError)) throw error;
      result.invalid += 1;
      if (result.errors.length < MAX_REPORTED_ERRORS) {
        result.errors.push({ row: info.lines, message: error.message });
      }
    }
  });
  return result;
}

function readRows(kind: ImportKind, content: string) {
  const { required } = IMPORT_FORMATS[kind];
  let rows: { record: Row; info: { lines: number } }[];
  try {
    rows = parse(content, {
      bom: true,
      delimiter: [',', ';', '\t'],
      columns: (header: string[]) =>
        header.map((name) => name.trim().toLowerCase().replace(/\s+/g, '_')),
      info: true,
      relax_column_count: true,
      skip_empty_lines: true,
      trim: true,
    }) as unknown as typeof rows;
  } catch {
    throw new CsvFileError('This is not a readable CSV file.');
  }
  const [first] = rows;
  if (!first) throw new CsvFileError('The file has no rows.');
  if (rows.length > IMPORT_MAX_ROWS) {
    throw new CsvFileError(`The file has more than ${IMPORT_MAX_ROWS} rows. Please split it.`);
  }
  const missing = required.filter((column) => !(column in first.record));
  if (missing.length > 0) throw new CsvFileError(`Missing columns: ${missing.join(', ')}.`);
  return rows;
}

/** Maps contract fields back to the column that a person has to correct. */
const COLUMN: Record<string, string> = {
  startedAt: 'start',
  durationMinutes: 'duration_minutes',
  workoutType: 'type',
  distanceMeters: 'distance_km',
  calories: 'calories',
  quality: 'quality',
  bookTitle: 'book',
  author: 'author',
  totalPages: 'total_pages',
  pagesRead: 'pages',
};

/** Validated afterwards by the same schema as manual entries. */
type Draft = { [K in keyof CreateActivityInput]?: unknown } & Record<string, unknown>;

const CONVERTERS: Record<ImportKind, (row: Row, timezone: string) => Draft> = {
  fitness: (row, timezone) => ({
    type: 'WORKOUT',
    startedAt: instant(row, 'start', timezone).toISOString(),
    durationMinutes: number(row, 'duration_minutes'),
    workoutType: workoutType(row.type ?? ''),
    distanceMeters: number(row, 'distance_km', 1000),
    calories: number(row, 'calories'),
  }),
  sleep: (row, timezone) => {
    const start = instant(row, 'start', timezone);
    const minutes = (instant(row, 'end', timezone).getTime() - start.getTime()) / 60_000;
    if (minutes < 1 || minutes > 24 * 60) {
      throw new RowError('end: must be within 24 hours after start');
    }
    return {
      type: 'SLEEP',
      startedAt: start.toISOString(),
      durationMinutes: Math.round(minutes),
      quality: number(row, 'quality'),
    };
  },
  reading: (row, timezone) => ({
    type: 'READING_SESSION',
    startedAt: instant(row, 'start', timezone).toISOString(),
    durationMinutes: number(row, 'duration_minutes'),
    bookTitle: row.book,
    author: row.author,
    totalPages: number(row, 'total_pages'),
    pagesRead: number(row, 'pages'),
    finished: /^(yes|true|1)$/i.test(row.finished ?? ''),
  }),
};

const TIME = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/;

/** Accepts `2026-01-05`, `2026-01-05 07:30` and full ISO times with an offset. */
function instant(row: Row, column: string, timezone: string): Date {
  const [, date, clock = '00:00', offset] = TIME.exec(row[column] ?? '') ?? [];
  // Rejects dates such as 31 February, which Date would silently move to March.
  const check = date && new Date(`${date}T${clock}Z`);
  if (!check || Number.isNaN(check.getTime()) || !check.toISOString().startsWith(date)) {
    throw new RowError(`${column}: use the format 2026-01-05 07:30`);
  }
  return offset
    ? new Date(`${date}T${clock}${offset}`)
    : zonedTimeToInstant(`${date}T${clock}`, timezone);
}

function number(row: Row, column: string, factor = 1): number | undefined {
  const text = row[column];
  if (!text) return undefined;
  const value = Number(text);
  if (Number.isNaN(value)) throw new RowError(`${column}: "${text.slice(0, 30)}" is not a number`);
  return Math.round(value * factor);
}

const WORKOUT_ALIASES: Record<string, string> = {
  running: 'run',
  jog: 'run',
  jogging: 'run',
  walking: 'walk',
  hike: 'walk',
  hiking: 'walk',
  cycling: 'cycle',
  ride: 'cycle',
  bike: 'cycle',
  biking: 'cycle',
  swimming: 'swim',
  weights: 'strength',
  gym: 'strength',
  strength_training: 'strength',
};

function workoutType(text: string): string {
  const name = text.toLowerCase().replace(/\s+/g, '_');
  const known = WORKOUT_ALIASES[name] ?? name;
  if (!known) throw new RowError('type: is required');
  return (WORKOUT_TYPES as readonly string[]).includes(known) ? known : 'other';
}
