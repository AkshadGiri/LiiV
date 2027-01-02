import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  type ActivityCategory,
  type ActivityItem,
  type ActivityType,
  addDays,
  type BookProgress,
  type CategoryAnalytics,
  type DateRange,
  type Insights,
  type ListActivitiesQuery,
  localDate,
  type Period,
  type PublicBooksQuery,
  type PublicProfile,
  type PublicRangeQuery,
  type PublicSummaryQuery,
  readableCategories,
  type RecordListQuery,
} from '@liiv/shared';
import type { Page } from '../../common/response.interceptor';
import { PrismaService } from '../../database/prisma.service';
import { ActivitiesService } from '../activities/activities.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { InsightsService } from '../insights/insights.service';
import type { ApiKeyContext } from '../developer/api-key.service';

const DEFAULT_DAYS = { day: 30, week: 84 };

/** Applies the permissions of a key to the services that the web app uses too. */
@Injectable()
export class PublicApiService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activities: ActivitiesService,
    private readonly analytics: AnalyticsService,
    private readonly insightsService: InsightsService,
  ) {}

  async profile(userId: string): Promise<PublicProfile> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: { profile: true, preference: true },
    });
    return {
      id: user.id,
      displayName: user.profile?.displayName ?? '',
      timezone: user.preference?.timezone ?? 'UTC',
      createdAt: user.createdAt.toISOString(),
    };
  }

  list({ userId, scopes }: ApiKeyContext, query: ListActivitiesQuery): Promise<Page<ActivityItem>> {
    const readable = readableCategories(scopes);
    const refused = query.category?.find((category) => !readable.includes(category));
    if (refused) throw new ForbiddenException(`This API key cannot read ${refused}.`);
    return this.activities.list(userId, { ...query, category: query.category ?? readable });
  }

  listType(
    { userId }: ApiKeyContext,
    type: ActivityType,
    query: RecordListQuery,
  ): Promise<Page<ActivityItem>> {
    return this.activities.list(userId, { ...query, type: [type] });
  }

  books({ userId }: ApiKeyContext, query: PublicBooksQuery): Promise<BookProgress[]> {
    return this.activities.books(userId, query.status);
  }

  async get({ userId, scopes }: ApiKeyContext, id: string): Promise<ActivityItem> {
    const activity = await this.activities.get(userId, id);
    // The same answer as for a missing record, so its existence stays hidden.
    if (!readableCategories(scopes).includes(activity.category)) {
      throw new NotFoundException('Activity not found.');
    }
    return activity;
  }

  async periods(
    { userId, scopes }: ApiKeyContext,
    granularity: 'day' | 'week',
    query: PublicRangeQuery,
  ): Promise<Period[]> {
    const range = await this.rangeOf(userId, query, DEFAULT_DAYS[granularity]);
    return this.analytics.periods(userId, readableCategories(scopes), range, granularity);
  }

  async summary(
    { userId }: ApiKeyContext,
    category: ActivityCategory,
    { granularity, ...query }: PublicSummaryQuery,
  ): Promise<CategoryAnalytics> {
    const range = await this.rangeOf(userId, query, DEFAULT_DAYS.day);
    return this.analytics.category(userId, category, { ...range, granularity });
  }

  async insights({ userId, scopes }: ApiKeyContext, query: PublicRangeQuery): Promise<Insights> {
    const range = await this.rangeOf(userId, query, DEFAULT_DAYS.day);
    return this.insightsService.insights(userId, range, readableCategories(scopes));
  }

  private async rangeOf(
    userId: string,
    { from, to }: PublicRangeQuery,
    defaultDays: number,
  ): Promise<DateRange> {
    if (from && to) return { from, to };
    const { timezone } = await this.prisma.userPreference.findUniqueOrThrow({ where: { userId } });
    const today = localDate(new Date(), timezone);
    return { from: addDays(today, 1 - defaultDays), to: today };
  }
}
