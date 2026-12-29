import { Module } from '@nestjs/common';
import { DemoModule } from '../demo/demo.module';
import { DeveloperModule } from '../developer/developer.module';
import { ImportsModule } from '../imports/imports.module';
import { InsightsModule } from '../insights/insights.module';
import { IntegrationsModule } from '../integrations/integrations.module';
import { MaintenanceService } from './maintenance.service';

@Module({
  imports: [DemoModule, DeveloperModule, ImportsModule, InsightsModule, IntegrationsModule],
  providers: [MaintenanceService],
})
export class MaintenanceModule {}
