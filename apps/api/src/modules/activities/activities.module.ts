import { Module } from '@nestjs/common';
import { AnalyticsModule } from '../analytics/analytics.module';
import { ActivitiesController } from './activities.controller';
import { ActivitiesService } from './activities.service';
import { ActivityWriter } from './activity.writer';

@Module({
  imports: [AnalyticsModule],
  controllers: [ActivitiesController],
  providers: [ActivitiesService, ActivityWriter],
  exports: [ActivitiesService, ActivityWriter],
})
export class ActivitiesModule {}
