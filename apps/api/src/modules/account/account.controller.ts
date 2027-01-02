import { pipeline } from 'node:stream/promises';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Logger,
  Param,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type Account,
  accountSchema,
  changePasswordSchema,
  deleteAccountSchema,
  exportFormatSchema,
  type Privacy,
  privacySchema,
  type SessionInfo,
  sessionSchema,
  updateAccountSchema,
  updatePrivacySchema,
} from '@liiv/shared';
import type { Response } from 'express';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { envelope } from '../../common/envelope';
import { RateLimit } from '../../common/rate-limit.guard';
import { AuditService } from '../audit/audit.service';
import { Auth } from '../auth/auth.guard';
import { type AuthContext, SessionService } from '../auth/session.service';
import { AccountService } from './account.service';
import { ExportService } from './export.service';

class UpdateAccountDto extends createZodDto(updateAccountSchema) {}
class ChangePasswordDto extends createZodDto(changePasswordSchema) {}
class UpdatePrivacyDto extends createZodDto(updatePrivacySchema) {}
class DeleteAccountDto extends createZodDto(deleteAccountSchema) {}
class ExportQueryDto extends createZodDto(z.object({ format: exportFormatSchema })) {}
class PrivacyResponseDto extends createZodDto(envelope(privacySchema)) {}
class SessionParamDto extends createZodDto(z.object({ id: z.uuid() })) {}
class AccountResponseDto extends createZodDto(envelope(accountSchema)) {}
class SessionsResponseDto extends createZodDto(envelope(z.array(sessionSchema))) {}
class RevokedSessionsResponseDto extends createZodDto(
  envelope(z.object({ revoked: z.number() })),
) {}

@ApiTags('Account')
@ApiCookieAuth()
@Controller('account')
export class AccountController {
  private readonly logger = new Logger(AccountController.name);

  constructor(
    private readonly accounts: AccountService,
    private readonly sessions: SessionService,
    private readonly exports: ExportService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'The signed-in account' })
  @ApiOkResponse({ type: AccountResponseDto })
  get(@Auth() auth: AuthContext): Promise<Account> {
    return this.accounts.get(auth.userId);
  }

  @Patch()
  @ApiOperation({ summary: 'Update name or timezone' })
  @ApiOkResponse({ type: AccountResponseDto })
  update(@Auth() auth: AuthContext, @Body() body: UpdateAccountDto): Promise<Account> {
    return this.accounts.update(auth.userId, body);
  }

  @Post('password')
  @HttpCode(200)
  @RateLimit('change-password', 10, 15 * 60)
  @ApiOperation({ summary: 'Change the password and sign out other sessions' })
  async changePassword(@Auth() auth: AuthContext, @Body() body: ChangePasswordDto): Promise<null> {
    await this.accounts.changePassword(auth, body);
    return null;
  }

  @Get('privacy')
  @ApiOperation({ summary: 'Categories that programs and a language model may use' })
  @ApiOkResponse({ type: PrivacyResponseDto })
  privacy(@Auth() auth: AuthContext): Promise<Privacy> {
    return this.accounts.privacy(auth.userId);
  }

  @Patch('privacy')
  @ApiOperation({ summary: 'Change what programs and a language model may use' })
  @ApiOkResponse({ type: PrivacyResponseDto })
  updatePrivacy(@Auth() auth: AuthContext, @Body() body: UpdatePrivacyDto): Promise<Privacy> {
    return this.accounts.updatePrivacy(auth.userId, body);
  }

  @Get('export')
  @RateLimit('account-export', 10, 3600)
  @ApiOperation({ summary: 'Download all your data (json) or all your records (csv)' })
  async export(
    @Auth() { userId }: AuthContext,
    @Query() { format }: ExportQueryDto,
    @Res() res: Response,
  ): Promise<void> {
    await this.audit.record(userId, 'account.exported', { format });
    const day = new Date().toISOString().slice(0, 10);
    res.setHeader(
      'content-type',
      format === 'csv' ? 'text/csv; charset=utf-8' : 'application/json',
    );
    res.setHeader('content-disposition', `attachment; filename="liiv-export-${day}.${format}"`);
    res.setHeader('cache-control', 'no-store');
    try {
      await pipeline(this.exports[format](userId), res);
    } catch (error) {
      // The connection was cut, so the browser reports a failed download, not a complete file.
      this.logger.warn(`An export did not finish (${error instanceof Error ? error.name : ''})`);
    }
  }

  @Post('delete')
  @HttpCode(200)
  @RateLimit('account-delete', 10, 15 * 60)
  @ApiOperation({ summary: 'Delete the account and everything in it, at once' })
  async delete(
    @Auth() { userId }: AuthContext,
    @Body() body: DeleteAccountDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<null> {
    await this.accounts.delete(userId, body);
    this.sessions.clearCookie(res);
    return null;
  }

  @Get('sessions')
  @ApiOperation({ summary: 'List active sessions' })
  @ApiOkResponse({ type: SessionsResponseDto })
  listSessions(@Auth() auth: AuthContext): Promise<SessionInfo[]> {
    return this.sessions.list(auth);
  }

  @Delete('sessions')
  @ApiOperation({ summary: 'Revoke every active session except the current one' })
  @ApiOkResponse({ type: RevokedSessionsResponseDto })
  async revokeOtherSessions(@Auth() auth: AuthContext): Promise<{ revoked: number }> {
    return { revoked: await this.accounts.revokeOtherSessions(auth) };
  }

  @Delete('sessions/:id')
  @ApiOperation({ summary: 'Revoke a session' })
  async revokeSession(@Auth() auth: AuthContext, @Param() { id }: SessionParamDto): Promise<null> {
    await this.accounts.revokeSession(auth.userId, id);
    return null;
  }
}
