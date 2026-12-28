import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Logger,
  Param,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  type ConnectError,
  integrationIdSchema,
  type IntegrationInfo,
  integrationSchema,
  type SyncRunInfo,
  syncRunSchema,
} from '@liiv/shared';
import type { Request, Response } from 'express';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { baseCookieOptions, readCookie } from '../../common/cookies';
import { envelope } from '../../common/envelope';
import { RateLimit } from '../../common/rate-limit.guard';
import { ENV } from '../../config/config.module';
import type { Env } from '../../config/env';
import { Auth } from '../auth/auth.guard';
import { OAUTH_STATE_TTL_SECONDS } from '../auth/oauth/oauth-state.service';
import type { AuthContext } from '../auth/session.service';
import { ConnectFlowError, IntegrationsService } from './integrations.service';

const STATE_COOKIE = 'liiv_connect_state';

const flag = z.stringbool().default(false);
class IntegrationParamDto extends createZodDto(z.object({ id: integrationIdSchema })) {}
class ConnectQueryDto extends createZodDto(z.object({ private: flag })) {}
class DisconnectQueryDto extends createZodDto(z.object({ deleteRecords: flag })) {}
class CallbackQueryDto extends createZodDto(
  z.object({
    code: z.string().max(2048).optional(),
    state: z.string().max(128).optional(),
    error: z.string().max(256).optional(),
  }),
) {}
class IntegrationsResponseDto extends createZodDto(envelope(z.array(integrationSchema))) {}
class RunResponseDto extends createZodDto(envelope(syncRunSchema)) {}
class RunsResponseDto extends createZodDto(envelope(z.array(syncRunSchema))) {}

@ApiTags('Integrations')
@ApiCookieAuth()
@Controller('integrations')
export class IntegrationsController {
  private readonly logger = new Logger(IntegrationsController.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly integrations: IntegrationsService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Every supported provider with its connection status' })
  @ApiOkResponse({ type: IntegrationsResponseDto })
  list(@Auth() auth: AuthContext): Promise<IntegrationInfo[]> {
    return this.integrations.list(auth.userId);
  }

  @Get(':id/connect')
  @RateLimit('integration-connect', 30, 60)
  @ApiOperation({ summary: "Redirect to the provider's consent page" })
  async connect(
    @Auth() auth: AuthContext,
    @Param() { id }: IntegrationParamDto,
    @Query() query: ConnectQueryDto,
    @Res() res: Response,
  ): Promise<void> {
    const { url, state } = await this.integrations.beginConnect(auth.userId, id, query.private);
    res.cookie(STATE_COOKIE, state, {
      ...baseCookieOptions(this.env),
      maxAge: OAUTH_STATE_TTL_SECONDS * 1000,
    });
    res.redirect(url);
  }

  @Get(':id/callback')
  @RateLimit('integration-callback', 30, 60)
  @ApiOperation({ summary: 'Finish connecting and redirect to the web app' })
  async callback(
    @Auth() auth: AuthContext,
    @Param() { id }: IntegrationParamDto,
    @Query() query: CallbackQueryDto,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    res.clearCookie(STATE_COOKIE, baseCookieOptions(this.env));
    const page = `${this.env.WEB_ORIGIN}/integrations`;
    try {
      const browserState = readCookie(req, STATE_COOKIE);
      await this.integrations.completeConnect(auth.userId, id, query, browserState);
      res.redirect(`${page}?connected=${id}`);
    } catch (error) {
      let code: ConnectError = 'connect_failed';
      if (error instanceof ConnectFlowError) code = error.code;
      else this.logger.error('Connecting failed', error instanceof Error ? error.stack : '');
      res.redirect(`${page}?error=${code}`);
    }
  }

  @Post(':id/sync')
  @HttpCode(202)
  @RateLimit('integration-sync', 20, 60)
  @ApiOperation({ summary: 'Queue a sync' })
  @ApiAcceptedResponse({ type: RunResponseDto })
  sync(@Auth() auth: AuthContext, @Param() { id }: IntegrationParamDto): Promise<SyncRunInfo> {
    return this.integrations.sync(auth.userId, id);
  }

  @Get(':id/runs')
  @ApiOperation({ summary: 'The latest syncs' })
  @ApiOkResponse({ type: RunsResponseDto })
  runs(@Auth() auth: AuthContext, @Param() { id }: IntegrationParamDto): Promise<SyncRunInfo[]> {
    return this.integrations.runs(auth.userId, id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Disconnect, optionally deleting the imported records' })
  async disconnect(
    @Auth() auth: AuthContext,
    @Param() { id }: IntegrationParamDto,
    @Query() { deleteRecords }: DisconnectQueryDto,
  ): Promise<null> {
    await this.integrations.disconnect(auth.userId, id, deleteRecords);
    return null;
  }
}
