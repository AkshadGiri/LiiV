import { apiErrorSchema } from '@liiv/shared';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/** Documents a response body in the standard `{ data, meta }` envelope. */
export function envelope<T extends z.ZodType>(data: T) {
  return z.object({ data, meta: z.object({ requestId: z.string() }) });
}

export class ApiErrorDto extends createZodDto(apiErrorSchema) {}
