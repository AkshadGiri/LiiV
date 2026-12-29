import { Module } from '@nestjs/common';
import { ENV } from '../../config/config.module';
import { AnalyticsModule } from '../analytics/analytics.module';
import { InsightsController } from './insights.controller';
import { InsightsRepository } from './insights.repository';
import { InsightsService } from './insights.service';
import { createLanguageModel, LANGUAGE_MODEL } from './language-model';

@Module({
  imports: [AnalyticsModule],
  controllers: [InsightsController],
  providers: [
    InsightsRepository,
    InsightsService,
    { provide: LANGUAGE_MODEL, useFactory: createLanguageModel, inject: [ENV] },
  ],
  exports: [InsightsService],
})
export class InsightsModule {}
