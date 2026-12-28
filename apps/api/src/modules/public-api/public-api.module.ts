import { Module } from '@nestjs/common';
import { ActivitiesModule } from '../activities/activities.module';
import { AnalyticsModule } from '../analytics/analytics.module';
import { DeveloperModule } from '../developer/developer.module';
import { PublicApiController } from './public-api.controller';
import { PublicApiService } from './public-api.service';

@Module({
  imports: [ActivitiesModule, AnalyticsModule, DeveloperModule],
  controllers: [PublicApiController],
  providers: [PublicApiService],
})
export class PublicApiModule {}
