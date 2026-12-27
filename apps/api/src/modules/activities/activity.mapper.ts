import type { ActivityItem } from '@liiv/shared';
import type { Prisma } from '@prisma/client';

export const ACTIVITY_INCLUDE = {
  source: true,
  coding: true,
  fitness: true,
  sleep: true,
  reading: { include: { book: true } },
  focus: true,
  productivity: true,
} satisfies Prisma.ActivityInclude;

type ActivityRow = Prisma.ActivityGetPayload<{ include: typeof ACTIVITY_INCLUDE }>;

/** The one place that decides which columns leave the API. */
export function toActivityItem(row: ActivityRow): ActivityItem {
  return {
    id: row.id,
    type: row.type,
    category: row.category,
    title: row.title,
    url: row.url,
    source: {
      id: row.source.id,
      name: row.source.name,
      isSimulated: row.source.isSimulated,
    },
    occurredAt: row.occurredAt.toISOString(),
    startedAt: row.startedAt?.toISOString() ?? null,
    endedAt: row.endedAt?.toISOString() ?? null,
    durationMinutes: row.durationMinutes,
    details: detailsOf(row),
  };
}

function detailsOf(row: ActivityRow): ActivityItem['details'] {
  if (row.coding) {
    const { repository, reference, additions, deletions, state } = row.coding;
    return { repository, reference, additions, deletions, state };
  }
  if (row.fitness) {
    const { workoutType, distanceMeters, calories, avgHeartRate, steps } = row.fitness;
    return { workoutType, distanceMeters, calories, avgHeartRate, steps };
  }
  if (row.sleep) {
    const { quality, deepMinutes, remMinutes, awakeMinutes } = row.sleep;
    return { quality, deepMinutes, remMinutes, awakeMinutes };
  }
  if (row.reading) {
    const { book, pagesRead } = row.reading;
    return { bookTitle: book?.title ?? null, author: book?.author || null, pagesRead };
  }
  if (row.focus) return { project: row.focus.project, interruptions: row.focus.interruptions };
  if (row.productivity) {
    return { project: row.productivity.project, attendeeCount: row.productivity.attendeeCount };
  }
  return {};
}
