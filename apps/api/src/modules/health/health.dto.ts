import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { envelope } from '../../common/envelope';

const dependency = z.enum(['up', 'down']);

export class LivenessResponseDto extends createZodDto(
  envelope(z.object({ status: z.literal('ok') })),
) {}

export class ReadinessResponseDto extends createZodDto(
  envelope(z.object({ database: dependency, redis: dependency })),
) {}
