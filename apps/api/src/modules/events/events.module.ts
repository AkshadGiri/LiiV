import { Global, Module } from '@nestjs/common';
import { CredentialVault } from '../integrations/credential-vault';
import { EventsService } from './events.service';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { WebhooksController } from './webhooks.controller';
import { WebhooksService } from './webhooks.service';

@Global()
@Module({
  controllers: [NotificationsController, WebhooksController],
  providers: [CredentialVault, EventsService, NotificationsService, WebhooksService],
  exports: [EventsService, NotificationsService, WebhooksService],
})
export class EventsModule {}
