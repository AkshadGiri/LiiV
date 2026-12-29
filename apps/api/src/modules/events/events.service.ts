import { Injectable, Logger } from '@nestjs/common';
import { type NewNotification, NotificationsService } from './notifications.service';
import { type AppEvent, WebhooksService } from './webhooks.service';

/**
 * Tells the user and their programs what happened. Call it after the change has been committed. It
 * never throws, because a message must not undo or repeat the work it is about.
 */
@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);

  constructor(
    private readonly notifications: NotificationsService,
    private readonly webhooks: WebhooksService,
  ) {}

  async emit(userId: string, event: AppEvent, notification?: NewNotification): Promise<void> {
    try {
      if (notification) await this.notifications.add(userId, notification);
      await this.webhooks.publish(userId, event);
    } catch (error) {
      this.logger.error(`Could not publish ${event.type}`, error instanceof Error && error.stack);
    }
  }
}
