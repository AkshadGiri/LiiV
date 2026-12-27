import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  activityCategorySchema,
  type CategoryAnalytics,
  categoryAnalyticsSchema,
  categoryQuerySchema,
  dateRangeSchema,
  type Overview,
  overviewSchema,
} from '@liiv/shared';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { envelope } from '../../common/envelope';
import { Auth } from '../auth/auth.guard';
import type { AuthContext } from '../auth/session.service';
import { AnalyticsService } from './analytics.service';

class DateRangeDto extends createZodDto(dateRangeSchema) {}
class CategoryQueryDto extends createZodDto(categoryQuerySchema) {}
class CategoryParamDto extends createZodDto(z.object({ category: activityCategorySchema })) {}
class OverviewResponseDto extends createZodDto(envelope(overviewSchema)) {}
class CategoryResponseDto extends createZodDto(envelope(categoryAnalyticsSchema)) {}

@ApiTags('Analytics')
@ApiCookieAuth()
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Totals, consistency and daily counts across all categories' })
  @ApiOkResponse({ type: OverviewResponseDto })
  overview(@Auth() auth: AuthContext, @Query() query: DateRangeDto): Promise<Overview> {
    return this.analytics.overview(auth.userId, query);
  }

  @Get('categories/:category')
  @ApiOperation({ summary: 'Statistics, trend and breakdown for one category' })
  @ApiOkResponse({ type: CategoryResponseDto })
  category(
    @Auth() auth: AuthContext,
    @Param() { category }: CategoryParamDto,
    @Query() query: CategoryQueryDto,
  ): Promise<CategoryAnalytics> {
    return this.analytics.category(auth.userId, category, query);
  }
}
