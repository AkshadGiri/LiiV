import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type Account,
  accountSchema,
  changePasswordSchema,
  type SessionInfo,
  sessionSchema,
  updateAccountSchema,
} from '@liiv/shared';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { envelope } from '../../common/envelope';
import { RateLimit } from '../../common/rate-limit.guard';
import { Auth } from '../auth/auth.guard';
import { type AuthContext, SessionService } from '../auth/session.service';
import { AccountService } from './account.service';

class UpdateAccountDto extends createZodDto(updateAccountSchema) {}
class ChangePasswordDto extends createZodDto(changePasswordSchema) {}
class SessionParamDto extends createZodDto(z.object({ id: z.uuid() })) {}
class AccountResponseDto extends createZodDto(envelope(accountSchema)) {}
class SessionsResponseDto extends createZodDto(envelope(z.array(sessionSchema))) {}

@ApiTags('Account')
@ApiCookieAuth()
@Controller('account')
export class AccountController {
  constructor(
    private readonly accounts: AccountService,
    private readonly sessions: SessionService,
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

  @Get('sessions')
  @ApiOperation({ summary: 'List active sessions' })
  @ApiOkResponse({ type: SessionsResponseDto })
  listSessions(@Auth() auth: AuthContext): Promise<SessionInfo[]> {
    return this.sessions.list(auth);
  }

  @Delete('sessions/:id')
  @ApiOperation({ summary: 'Revoke a session' })
  async revokeSession(@Auth() auth: AuthContext, @Param() { id }: SessionParamDto): Promise<null> {
    await this.accounts.revokeSession(auth.userId, id);
    return null;
  }
}
