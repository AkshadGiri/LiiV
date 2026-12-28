import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  type ApiKeyInfo,
  apiKeySchema,
  type ApiUsage,
  apiUsageSchema,
  createApiKeySchema,
  type NewApiKey,
  newApiKeySchema,
} from '@liiv/shared';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { envelope } from '../../common/envelope';
import { RateLimit } from '../../common/rate-limit.guard';
import { Auth } from '../auth/auth.guard';
import type { AuthContext } from '../auth/session.service';
import { ApiKeyService } from './api-key.service';
import { ApiUsageService } from './api-usage.service';

class KeyParamDto extends createZodDto(z.object({ id: z.uuid() })) {}
class CreateApiKeyDto extends createZodDto(createApiKeySchema) {}
class ApiKeysResponseDto extends createZodDto(envelope(z.array(apiKeySchema))) {}
class NewApiKeyResponseDto extends createZodDto(envelope(newApiKeySchema)) {}
class ApiUsageResponseDto extends createZodDto(envelope(apiUsageSchema)) {}

/** Manages keys. It needs a session, so a leaked key can never create another one. */
@ApiTags('Developer')
@ApiCookieAuth()
@Controller('developer')
export class DeveloperController {
  constructor(
    private readonly keys: ApiKeyService,
    private readonly requests: ApiUsageService,
  ) {}

  @Get('keys')
  @ApiOperation({ summary: 'Active API keys, without their secrets' })
  @ApiOkResponse({ type: ApiKeysResponseDto })
  list(@Auth() { userId }: AuthContext): Promise<ApiKeyInfo[]> {
    return this.keys.list(userId);
  }

  @Post('keys')
  @RateLimit('api-key-create', 30, 3600)
  @ApiOperation({ summary: 'Create a key. The secret is returned only once' })
  @ApiCreatedResponse({ type: NewApiKeyResponseDto })
  create(@Auth() { userId }: AuthContext, @Body() body: CreateApiKeyDto): Promise<NewApiKey> {
    return this.keys.create(userId, body);
  }

  @Post('keys/:id/rotate')
  @HttpCode(200)
  @RateLimit('api-key-rotate', 30, 3600)
  @ApiOperation({ summary: 'Replace the secret. The old one stops working at once' })
  @ApiOkResponse({ type: NewApiKeyResponseDto })
  rotate(@Auth() { userId }: AuthContext, @Param() { id }: KeyParamDto): Promise<NewApiKey> {
    return this.keys.rotate(userId, id);
  }

  @Delete('keys/:id')
  @ApiOperation({ summary: 'Revoke a key' })
  async revoke(@Auth() { userId }: AuthContext, @Param() { id }: KeyParamDto): Promise<null> {
    await this.keys.revoke(userId, id);
    return null;
  }

  @Get('usage')
  @ApiOperation({ summary: 'Requests per day and the latest requests' })
  @ApiOkResponse({ type: ApiUsageResponseDto })
  usage(@Auth() { userId }: AuthContext): Promise<ApiUsage> {
    return this.requests.usage(userId);
  }
}
