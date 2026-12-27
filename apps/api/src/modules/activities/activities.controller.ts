import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import {
  ApiBody,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { SchemaObject } from '@nestjs/swagger/dist/interfaces/open-api-spec.interface';
import {
  type ActivityItem,
  activitySchema,
  type BookProgress,
  bookSchema,
  type CreateActivityInput,
  createActivitySchema,
  listActivitiesSchema,
} from '@liiv/shared';
import { createZodDto, ZodValidationPipe } from 'nestjs-zod';
import { z } from 'zod';
import { envelope, pageEnvelope } from '../../common/envelope';
import type { Page } from '../../common/response.interceptor';
import { Auth } from '../auth/auth.guard';
import type { AuthContext } from '../auth/session.service';
import { ActivitiesService } from './activities.service';

const EARLIEST = Date.UTC(2000, 0, 1);
/** Tolerates a client clock that is slightly ahead. */
const CLOCK_SKEW_MS = 5 * 60_000;

const createSchema = createActivitySchema.superRefine((input, ctx) => {
  const start = Date.parse(input.startedAt);
  const minutes = 'durationMinutes' in input ? (input.durationMinutes ?? 0) : 0;
  if (start < EARLIEST) {
    ctx.addIssue({ code: 'custom', path: ['startedAt'], message: 'must be after the year 2000' });
  }
  if (start + minutes * 60_000 > Date.now() + CLOCK_SKEW_MS) {
    ctx.addIssue({ code: 'custom', path: ['startedAt'], message: 'must not be in the future' });
  }
});

const createBodyDocs = z.toJSONSchema(createActivitySchema, {
  target: 'openapi-3.0',
  io: 'input',
}) as SchemaObject;

class ListActivitiesDto extends createZodDto(listActivitiesSchema) {}
class IdParamDto extends createZodDto(z.object({ id: z.uuid() })) {}
class ActivityResponseDto extends createZodDto(envelope(activitySchema)) {}
class ActivityPageDto extends createZodDto(pageEnvelope(activitySchema)) {}
class BooksResponseDto extends createZodDto(envelope(z.array(bookSchema))) {}

@ApiTags('Activities')
@ApiCookieAuth()
@Controller()
export class ActivitiesController {
  constructor(private readonly activities: ActivitiesService) {}

  @Get('activities')
  @ApiOperation({ summary: 'Search, filter and page through the timeline' })
  @ApiOkResponse({ type: ActivityPageDto })
  list(@Auth() auth: AuthContext, @Query() query: ListActivitiesDto): Promise<Page<ActivityItem>> {
    return this.activities.list(auth.userId, query);
  }

  @Get('activities/:id')
  @ApiOperation({ summary: 'One activity' })
  @ApiOkResponse({ type: ActivityResponseDto })
  get(@Auth() auth: AuthContext, @Param() { id }: IdParamDto): Promise<ActivityItem> {
    return this.activities.get(auth.userId, id);
  }

  @Post('activities')
  @ApiOperation({ summary: 'Record an activity by hand' })
  // A class cannot extend a union, so the body is validated and documented without a DTO.
  @ApiBody({ schema: createBodyDocs })
  @ApiCreatedResponse({ type: ActivityResponseDto })
  create(
    @Auth() auth: AuthContext,
    @Body(new ZodValidationPipe(createSchema)) body: CreateActivityInput,
  ): Promise<ActivityItem> {
    return this.activities.create(auth.userId, body);
  }

  @Delete('activities/:id')
  @ApiOperation({ summary: 'Delete a manual entry' })
  async delete(@Auth() auth: AuthContext, @Param() { id }: IdParamDto): Promise<null> {
    await this.activities.delete(auth.userId, id);
    return null;
  }

  @Get('books')
  @ApiOperation({ summary: 'Books with reading progress' })
  @ApiOkResponse({ type: BooksResponseDto })
  books(@Auth() auth: AuthContext): Promise<BookProgress[]> {
    return this.activities.books(auth.userId);
  }
}
