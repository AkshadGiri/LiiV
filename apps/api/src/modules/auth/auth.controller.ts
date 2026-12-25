import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthOptions } from '@liiv/shared';
import type { Request, Response } from 'express';
import { RateLimit } from '../../common/rate-limit.guard';
import { AuditService } from '../audit/audit.service';
import {
  AuthOptionsResponseDto,
  ForgotPasswordDto,
  LoginDto,
  ResetPasswordDto,
  SignupDto,
  VerifyEmailDto,
} from './auth.dto';
import { Auth, Public } from './auth.guard';
import { AuthService } from './auth.service';
import { OAuthService } from './oauth/oauth.service';
import { type AuthContext, SessionService } from './session.service';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
    private readonly oauth: OAuthService,
    private readonly audit: AuditService,
  ) {}

  @Get('options')
  @Public()
  @ApiOperation({ summary: 'Which OAuth sign-in providers are configured' })
  @ApiOkResponse({ type: AuthOptionsResponseDto })
  options(): AuthOptions {
    return this.oauth.options();
  }

  @Post('signup')
  @Public()
  @RateLimit('signup', 10, 60 * 60)
  @ApiOperation({ summary: 'Create an account and start a session' })
  async signup(
    @Body() body: SignupDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<null> {
    await this.sessions.start(req, res, await this.auth.signup(body));
    return null;
  }

  @Post('login')
  @HttpCode(200)
  @Public()
  @RateLimit('login', 20, 60)
  @ApiOperation({ summary: 'Start a session with email and password' })
  async login(
    @Body() body: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<null> {
    await this.sessions.start(req, res, await this.auth.login(body));
    return null;
  }

  @Post('logout')
  @HttpCode(200)
  @ApiOperation({ summary: 'End the current session' })
  async logout(
    @Auth() auth: AuthContext,
    @Res({ passthrough: true }) res: Response,
  ): Promise<null> {
    await this.sessions.revoke({ userId: auth.userId, id: auth.sessionId });
    this.sessions.clearCookie(res);
    await this.audit.record(auth.userId, 'auth.logout');
    return null;
  }

  @Post('verify-email')
  @HttpCode(200)
  @Public()
  @RateLimit('verify-email', 20, 60)
  @ApiOperation({ summary: 'Confirm an email address with an emailed token' })
  async verifyEmail(@Body() body: VerifyEmailDto): Promise<null> {
    await this.auth.verifyEmail(body.token);
    return null;
  }

  @Post('verify-email/resend')
  @HttpCode(202)
  @ApiOperation({ summary: 'Send a new confirmation email' })
  async resend(@Auth() auth: AuthContext): Promise<null> {
    await this.auth.resendVerification(auth.userId);
    return null;
  }

  @Post('forgot-password')
  @HttpCode(202)
  @Public()
  @RateLimit('forgot-password', 10, 15 * 60)
  @ApiOperation({ summary: 'Request a reset link. The answer never reveals if the account exists' })
  async forgotPassword(@Body() body: ForgotPasswordDto): Promise<null> {
    await this.auth.requestPasswordReset(body.email);
    return null;
  }

  @Post('reset-password')
  @HttpCode(200)
  @Public()
  @RateLimit('reset-password', 20, 60)
  @ApiOperation({ summary: 'Set a new password with an emailed token and sign out everywhere' })
  async resetPassword(@Body() body: ResetPasswordDto): Promise<null> {
    await this.auth.resetPassword(body.token, body.password);
    return null;
  }
}
