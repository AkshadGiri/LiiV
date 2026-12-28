import { Module } from '@nestjs/common';
import { DemoModule } from '../demo/demo.module';
import { ImportsModule } from '../imports/imports.module';
import { IntegrationsModule } from '../integrations/integrations.module';
import { MaintenanceService } from './maintenance.service';

@Module({
  imports: [DemoModule, ImportsModule, IntegrationsModule],
  providers: [MaintenanceService],
})
export class MaintenanceModule {}
