import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { type Notifications, notificationsSchema } from '@liiv/shared';
import { createZodDto } from 'nestjs-zod';
import { envelope } from '../../common/envelope';
import { Auth } from '../auth/auth.guard';
import type { AuthContext } from '../auth/session.service';
import { NotificationsService } from './notifications.service';

class NotificationsResponseDto extends createZodDto(envelope(notificationsSchema)) {}

@ApiTags('Notifications')
@ApiCookieAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'The latest notifications' })
  @ApiOkResponse({ type: NotificationsResponseDto })
  list(@Auth() { userId }: AuthContext): Promise<Notifications> {
    return this.notifications.list(userId);
  }

  @Post('read')
  @HttpCode(200)
  @ApiOperation({ summary: 'Mark all notifications as read' })
  async read(@Auth() { userId }: AuthContext): Promise<null> {
    await this.notifications.markAllRead(userId);
    return null;
  }
}
