import { type ActivityType, CATEGORY_BY_TYPE, type CreateActivityInput } from '@liiv/shared';

export interface BookInput {
  title: string;
  author: string;
  totalPages?: number;
  finished: boolean;
}

/** Fields of the one detail table that belongs to the activity's type. */
export type ActivityDetail =
  | {
      table: 'coding';
      data: {
        repository: string;
        reference: string;
        additions?: number;
        deletions?: number;
        state?: string;
      };
    }
  | {
      table: 'fitness';
      data: { workoutType: string; distanceMeters?: number; calories?: number };
    }
  | { table: 'sleep'; data: { quality?: number } }
  | { table: 'reading'; data: { pagesRead: number }; book: BookInput }
  | { table: 'focus'; data: { project?: string } }
  | { table: 'productivity'; data: { project?: string; attendeeCount?: number } };

/** What every source is normalized to before it is stored. */
export interface ActivityRecord {
  /** Stable ID from the source. Null only for manual entries. */
  externalId: string | null;
  type: ActivityType;
  title: string;
  url: string | null;
  /** Decides the day and the order. */
  occurredAt: Date;
  startedAt: Date;
  endedAt: Date;
  durationMinutes: number | null;
  detail: ActivityDetail;
}

/** Normalizes a manual entry or a CSV row. */
export function toRecord(
  input: CreateActivityInput,
  externalId: string | null = null,
): ActivityRecord {
  const startedAt = new Date(input.startedAt);
  const durationMinutes = ('durationMinutes' in input && input.durationMinutes) || null;
  const endedAt = new Date(startedAt.getTime() + (durationMinutes ?? 0) * 60_000);
  const base = {
    externalId,
    type: input.type,
    url: null,
    occurredAt: startedAt,
    startedAt,
    endedAt,
    durationMinutes,
  };
  switch (input.type) {
    case 'WORKOUT': {
      const { workoutType, distanceMeters, calories } = input;
      const title =
        workoutType === 'other'
          ? 'Workout'
          : workoutType.charAt(0).toUpperCase() + workoutType.slice(1);
      return {
        ...base,
        title,
        detail: { table: 'fitness', data: { workoutType, distanceMeters, calories } },
      };
    }
    case 'SLEEP':
      // A night belongs to the day you wake up.
      return {
        ...base,
        occurredAt: endedAt,
        title: 'Sleep',
        detail: { table: 'sleep', data: { quality: input.quality } },
      };
    case 'READING_SESSION': {
      const { bookTitle: title, author = '', totalPages, finished, pagesRead } = input;
      return {
        ...base,
        title,
        detail: {
          table: 'reading',
          data: { pagesRead },
          book: { title, author, totalPages, finished },
        },
      };
    }
    case 'FOCUS_SESSION':
      return {
        ...base,
        title: input.title,
        detail: { table: 'focus', data: { project: input.project } },
      };
    case 'TASK_COMPLETED':
    case 'LEARNING_SESSION':
      return {
        ...base,
        title: input.title,
        detail: { table: 'productivity', data: { project: input.project } },
      };
  }
}

export const categoryOf = (record: ActivityRecord) => CATEGORY_BY_TYPE[record.type];
