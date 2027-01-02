import { Module } from '@nestjs/common';
import { AnalyticsCache } from './analytics.cache';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsRepository } from './analytics.repository';
import { AnalyticsService } from './analytics.service';
import { RollupService } from './rollup.service';

@Module({
  controllers: [AnalyticsController],
  providers: [AnalyticsCache, AnalyticsRepository, AnalyticsService, RollupService],
  exports: [AnalyticsCache, AnalyticsRepository, AnalyticsService, RollupService],
})
export class AnalyticsModule {}
