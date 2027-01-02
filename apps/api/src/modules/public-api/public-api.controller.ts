import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type ActivityItem,
  activitySchema,
  type BookProgress,
  bookSchema,
  type CategoryAnalytics,
  categoryAnalyticsSchema,
  type Insights,
  insightsSchema,
  listActivitiesSchema,
  type Period,
  periodSchema,
  publicBooksSchema,
  type PublicProfile,
  publicProfileSchema,
  publicRangeSchema,
  publicSummarySchema,
  recordListSchema,
} from '@liiv/shared';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { envelope, pageEnvelope } from '../../common/envelope';
import type { Page } from '../../common/response.interceptor';
import type { ApiKeyContext } from '../developer/api-key.service';
import { ApiKey, Endpoint, PublicApi } from './api-key.guard';
import { PublicApiService } from './public-api.service';

class V1ActivitiesQueryDto extends createZodDto(listActivitiesSchema) {}
class V1RecordsQueryDto extends createZodDto(recordListSchema) {}
class V1RangeQueryDto extends createZodDto(publicRangeSchema) {}
class V1SummaryQueryDto extends createZodDto(publicSummarySchema) {}
class V1BooksQueryDto extends createZodDto(publicBooksSchema) {}
class V1IdParamDto extends createZodDto(z.object({ id: z.uuid() })) {}
class V1ProfileDto extends createZodDto(envelope(publicProfileSchema)) {}
class V1ActivityDto extends createZodDto(envelope(activitySchema)) {}
class V1ActivityPageDto extends createZodDto(pageEnvelope(activitySchema)) {}
class V1BooksDto extends createZodDto(envelope(z.array(bookSchema))) {}
class V1PeriodsDto extends createZodDto(envelope(z.array(periodSchema))) {}
class V1InsightsDto extends createZodDto(envelope(insightsSchema)) {}
class V1SummaryDto extends createZodDto(envelope(categoryAnalyticsSchema)) {}

type Records = Promise<Page<ActivityItem>>;
type Summary = Promise<CategoryAnalytics>;

/** The public contract. Changes that could break callers need a new version. */
@ApiTags('Public API v1')
@PublicApi()
@Controller('v1')
export class PublicApiController {
  constructor(private readonly api: PublicApiService) {}

  @Get('profile')
  @Endpoint('Your profile', 'profile:read')
  @ApiOkResponse({ type: V1ProfileDto })
  profile(@ApiKey() key: ApiKeyContext): Promise<PublicProfile> {
    return this.api.profile(key.userId);
  }

  @Get('activities')
  @Endpoint('Search and page through all records', 'any-category')
  @ApiOkResponse({ type: V1ActivityPageDto })
  activities(@ApiKey() key: ApiKeyContext, @Query() query: V1ActivitiesQueryDto): Records {
    return this.api.list(key, query);
  }

  @Get('activities/daily')
  @Endpoint('Totals per day', 'any-category')
  @ApiOkResponse({ type: V1PeriodsDto })
  daily(@ApiKey() key: ApiKeyContext, @Query() query: V1RangeQueryDto): Promise<Period[]> {
    return this.api.periods(key, 'day', query);
  }

  @Get('activities/weekly')
  @Endpoint('Totals per week', 'any-category')
  @ApiOkResponse({ type: V1PeriodsDto })
  weekly(@ApiKey() key: ApiKeyContext, @Query() query: V1RangeQueryDto): Promise<Period[]> {
    return this.api.periods(key, 'week', query);
  }

  @Get('activities/:id')
  @Endpoint('One record', 'any-category')
  @ApiOkResponse({ type: V1ActivityDto })
  activity(@ApiKey() key: ApiKeyContext, @Param() { id }: V1IdParamDto): Promise<ActivityItem> {
    return this.api.get(key, id);
  }

  @Get('coding/summary')
  @Endpoint('Coding statistics and trend', 'coding:read')
  @ApiOkResponse({ type: V1SummaryDto })
  coding(@ApiKey() key: ApiKeyContext, @Query() query: V1SummaryQueryDto): Summary {
    return this.api.summary(key, 'CODING', query);
  }

  @Get('coding/commits')
  @Endpoint('Commits', 'coding:read')
  @ApiOkResponse({ type: V1ActivityPageDto })
  commits(@ApiKey() key: ApiKeyContext, @Query() query: V1RecordsQueryDto): Records {
    return this.api.listType(key, 'COMMIT', query);
  }

  @Get('fitness/summary')
  @Endpoint('Fitness statistics and trend', 'fitness:read')
  @ApiOkResponse({ type: V1SummaryDto })
  fitness(@ApiKey() key: ApiKeyContext, @Query() query: V1SummaryQueryDto): Summary {
    return this.api.summary(key, 'FITNESS', query);
  }

  @Get('fitness/workouts')
  @Endpoint('Workouts', 'fitness:read')
  @ApiOkResponse({ type: V1ActivityPageDto })
  workouts(@ApiKey() key: ApiKeyContext, @Query() query: V1RecordsQueryDto): Records {
    return this.api.listType(key, 'WORKOUT', query);
  }

  @Get('sleep/summary')
  @Endpoint('Sleep statistics and trend', 'sleep:read')
  @ApiOkResponse({ type: V1SummaryDto })
  sleep(@ApiKey() key: ApiKeyContext, @Query() query: V1SummaryQueryDto): Summary {
    return this.api.summary(key, 'SLEEP', query);
  }

  @Get('sleep/history')
  @Endpoint('Nights', 'sleep:read')
  @ApiOkResponse({ type: V1ActivityPageDto })
  nights(@ApiKey() key: ApiKeyContext, @Query() query: V1RecordsQueryDto): Records {
    return this.api.listType(key, 'SLEEP', query);
  }

  @Get('reading/summary')
  @Endpoint('Reading statistics and trend', 'reading:read')
  @ApiOkResponse({ type: V1SummaryDto })
  reading(@ApiKey() key: ApiKeyContext, @Query() query: V1SummaryQueryDto): Summary {
    return this.api.summary(key, 'READING', query);
  }

  @Get('reading/sessions')
  @Endpoint('Reading sessions', 'reading:read')
  @ApiOkResponse({ type: V1ActivityPageDto })
  sessions(@ApiKey() key: ApiKeyContext, @Query() query: V1RecordsQueryDto): Records {
    return this.api.listType(key, 'READING_SESSION', query);
  }

  @Get('reading/books')
  @Endpoint('Books with reading progress', 'reading:read')
  @ApiOkResponse({ type: V1BooksDto })
  books(@ApiKey() key: ApiKeyContext, @Query() query: V1BooksQueryDto): Promise<BookProgress[]> {
    return this.api.books(key, query);
  }

  @Get('productivity/summary')
  @Endpoint('Productivity statistics and trend', 'productivity:read')
  @ApiOkResponse({ type: V1SummaryDto })
  productivity(@ApiKey() key: ApiKeyContext, @Query() query: V1SummaryQueryDto): Summary {
    return this.api.summary(key, 'PRODUCTIVITY', query);
  }

  @Get('insights')
  @Endpoint('Changes, patterns and links in your records', 'any-category')
  @ApiOkResponse({ type: V1InsightsDto })
  insights(@ApiKey() key: ApiKeyContext, @Query() query: V1RangeQueryDto): Promise<Insights> {
    return this.api.insights(key, query);
  }
}
