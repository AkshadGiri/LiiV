import { Module } from '@nestjs/common';
import { ActivitiesModule } from '../activities/activities.module';
import { AnalyticsModule } from '../analytics/analytics.module';
import { AuthModule } from '../auth/auth.module';
import { ConnectionService } from './connection.service';
import { CredentialVault } from './credential-vault';
import { GitHubAdapter } from './github.adapter';
import { GitLabAdapter } from './gitlab.adapter';
import { GoogleCalendarAdapter } from './google-calendar.adapter';
import { DEFAULT_INTEGRATION_ENDPOINTS, INTEGRATION_ENDPOINTS } from './integration.adapter';
import { IntegrationsController } from './integrations.controller';
import { IntegrationsService } from './integrations.service';
import { SyncService } from './sync.service';

@Module({
  imports: [ActivitiesModule, AnalyticsModule, AuthModule],
  controllers: [IntegrationsController],
  providers: [
    ConnectionService,
    CredentialVault,
    GitHubAdapter,
    GoogleCalendarAdapter,
    GitLabAdapter,
    IntegrationsService,
    SyncService,
    { provide: INTEGRATION_ENDPOINTS, useValue: DEFAULT_INTEGRATION_ENDPOINTS },
  ],
  exports: [ConnectionService, SyncService],
})
export class IntegrationsModule {}
