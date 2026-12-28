import { Controller, Get, Inject, Logger, Param, Query, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { type OAuthError, oauthProviderSchema } from '@liiv/shared';
import type { Request, Response } from 'express';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { baseCookieOptions, readCookie } from '../../../common/cookies';
import { RateLimit } from '../../../common/rate-limit.guard';
import { ENV } from '../../../config/config.module';
import type { Env } from '../../../config/env';
import { Public } from '../auth.guard';
import { SessionService } from '../session.service';
import { OAuthFlowError, OAuthService } from './oauth.service';
import { OAUTH_STATE_TTL_SECONDS } from './oauth-state.service';

const STATE_COOKIE = 'liiv_oauth_state';

class ProviderParamDto extends createZodDto(z.object({ provider: oauthProviderSchema })) {}
class CallbackQueryDto extends createZodDto(
  z.object({
    code: z.string().max(2048).optional(),
    state: z.string().max(128).optional(),
    error: z.string().max(256).optional(),
  }),
) {}

@ApiTags('Authentication')
@Public()
@Controller('auth/oauth/:provider')
export class OAuthController {
  private readonly logger = new Logger(OAuthController.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly oauth: OAuthService,
    private readonly sessions: SessionService,
  ) {}

  @Get('start')
  @RateLimit('oauth-start', 30, 60)
  @ApiOperation({ summary: 'Redirect to the provider' })
  async start(@Param() { provider }: ProviderParamDto, @Res() res: Response): Promise<void> {
    const { url, state } = await this.oauth.begin(provider);
    res.cookie(STATE_COOKIE, state, {
      ...baseCookieOptions(this.env),
      maxAge: OAUTH_STATE_TTL_SECONDS * 1000,
    });
    res.redirect(url);
  }

  @Get('callback')
  @RateLimit('oauth-callback', 30, 60)
  @ApiOperation({ summary: 'Finish sign-in and redirect to the web app' })
  async callback(
    @Param() { provider }: ProviderParamDto,
    @Query() query: CallbackQueryDto,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    res.clearCookie(STATE_COOKIE, baseCookieOptions(this.env));
    try {
      const userId = await this.oauth.complete(provider, query, readCookie(req, STATE_COOKIE));
      await this.sessions.start(req, res, userId);
      res.redirect(`${this.env.WEB_ORIGIN}/overview`);
    } catch (error) {
      let code: OAuthError = 'oauth_failed';
      if (error instanceof OAuthFlowError) code = error.code;
      else this.logger.error('OAuth callback failed', error instanceof Error ? error.stack : '');
      res.redirect(`${this.env.WEB_ORIGIN}/login?error=${code}`);
    }
  }
}
