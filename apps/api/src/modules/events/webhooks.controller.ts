import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  createWebhookSchema,
  type DeliveryInfo,
  deliverySchema,
  type NewWebhook,
  newWebhookSchema,
  updateWebhookSchema,
  type WebhookInfo,
  webhookSchema,
} from '@liiv/shared';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { envelope } from '../../common/envelope';
import { RateLimit } from '../../common/rate-limit.guard';
import { Auth } from '../auth/auth.guard';
import type { AuthContext } from '../auth/session.service';
import { WebhooksService } from './webhooks.service';

class WebhookParamDto extends createZodDto(z.object({ id: z.uuid() })) {}
class DeliveryParamDto extends createZodDto(z.object({ id: z.uuid(), deliveryId: z.uuid() })) {}
class CreateWebhookDto extends createZodDto(createWebhookSchema) {}
class UpdateWebhookDto extends createZodDto(updateWebhookSchema) {}
class WebhooksResponseDto extends createZodDto(envelope(z.array(webhookSchema))) {}
class WebhookResponseDto extends createZodDto(envelope(webhookSchema)) {}
class NewWebhookResponseDto extends createZodDto(envelope(newWebhookSchema)) {}
class DeliveryResponseDto extends createZodDto(envelope(deliverySchema)) {}
class DeliveriesResponseDto extends createZodDto(envelope(z.array(deliverySchema))) {}

@ApiTags('Webhooks')
@ApiCookieAuth()
@Controller('developer/webhooks')
export class WebhooksController {
  constructor(private readonly webhooks: WebhooksService) {}

  @Get()
  @ApiOperation({ summary: 'Webhooks, without their secrets' })
  @ApiOkResponse({ type: WebhooksResponseDto })
  list(@Auth() { userId }: AuthContext): Promise<WebhookInfo[]> {
    return this.webhooks.list(userId);
  }

  @Post()
  @RateLimit('webhook-create', 30, 3600)
  @ApiOperation({ summary: 'Create a webhook. The signing secret is returned only once' })
  @ApiCreatedResponse({ type: NewWebhookResponseDto })
  create(@Auth() { userId }: AuthContext, @Body() body: CreateWebhookDto): Promise<NewWebhook> {
    return this.webhooks.create(userId, body);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Switch a webhook on or off' })
  @ApiOkResponse({ type: WebhookResponseDto })
  update(
    @Auth() { userId }: AuthContext,
    @Param() { id }: WebhookParamDto,
    @Body() { enabled }: UpdateWebhookDto,
  ): Promise<WebhookInfo> {
    return this.webhooks.setEnabled(userId, id, enabled);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a webhook and its deliveries' })
  async remove(@Auth() { userId }: AuthContext, @Param() { id }: WebhookParamDto): Promise<null> {
    await this.webhooks.remove(userId, id);
    return null;
  }

  @Post(':id/test')
  @HttpCode(202)
  @RateLimit('webhook-test', 10, 60)
  @ApiOperation({ summary: 'Send a test event' })
  @ApiAcceptedResponse({ type: DeliveryResponseDto })
  test(@Auth() { userId }: AuthContext, @Param() { id }: WebhookParamDto): Promise<DeliveryInfo> {
    return this.webhooks.test(userId, id);
  }

  @Get(':id/deliveries')
  @ApiOperation({ summary: 'The latest deliveries' })
  @ApiOkResponse({ type: DeliveriesResponseDto })
  deliveries(
    @Auth() { userId }: AuthContext,
    @Param() { id }: WebhookParamDto,
  ): Promise<DeliveryInfo[]> {
    return this.webhooks.deliveries(userId, id);
  }

  @Post(':id/deliveries/:deliveryId/resend')
  @HttpCode(202)
  @RateLimit('webhook-resend', 10, 60)
  @ApiOperation({ summary: 'Send a failed delivery again' })
  @ApiAcceptedResponse({ type: DeliveryResponseDto })
  resend(
    @Auth() { userId }: AuthContext,
    @Param() { id, deliveryId }: DeliveryParamDto,
  ): Promise<DeliveryInfo> {
    return this.webhooks.resend(userId, id, deliveryId);
  }
}
