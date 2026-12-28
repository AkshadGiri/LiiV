import { createActivitySchema } from '@liiv/shared';

const EARLIEST = Date.UTC(2000, 0, 1);
/** Tolerates a client clock that is slightly ahead. */
const CLOCK_SKEW_MS = 5 * 60_000;

/** The shared contract plus rules that need the server's clock. */
export const entrySchema = createActivitySchema.superRefine((input, ctx) => {
  const start = Date.parse(input.startedAt);
  const minutes = 'durationMinutes' in input ? (input.durationMinutes ?? 0) : 0;
  if (start < EARLIEST) {
    ctx.addIssue({ code: 'custom', path: ['startedAt'], message: 'must be after the year 2000' });
  }
  if (start + minutes * 60_000 > Date.now() + CLOCK_SKEW_MS) {
    ctx.addIssue({ code: 'custom', path: ['startedAt'], message: 'must not be in the future' });
  }
});
