import { apiErrorSchema } from '@liiv/shared';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const meta = z.object({ requestId: z.string() });
const dependency = z.enum(['up', 'down']);

export class LivenessResponseDto extends createZodDto(
  z.object({ data: z.object({ status: z.literal('ok') }), meta }),
) {}

export class ReadinessResponseDto extends createZodDto(
  z.object({ data: z.object({ database: dependency, redis: dependency }), meta }),
) {}

export class ApiErrorDto extends createZodDto(apiErrorSchema) {}
