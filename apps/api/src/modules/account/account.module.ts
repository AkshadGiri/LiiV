import { Module } from '@nestjs/common';
import { AnalyticsModule } from '../analytics/analytics.module';
import { AuthModule } from '../auth/auth.module';
import { IntegrationsModule } from '../integrations/integrations.module';
import { MailModule } from '../mail/mail.module';
import { AccountController } from './account.controller';
import { AccountService } from './account.service';
import { ExportService } from './export.service';

@Module({
  imports: [AuthModule, AnalyticsModule, IntegrationsModule, MailModule],
  controllers: [AccountController],
  providers: [AccountService, ExportService],
})
export class AccountModule {}
