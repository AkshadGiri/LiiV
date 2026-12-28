import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { OAuthController } from './oauth/oauth.controller';
import { DEFAULT_OAUTH_ENDPOINTS, OAUTH_ENDPOINTS } from './oauth/oauth.providers';
import { OAuthService } from './oauth/oauth.service';
import { OAuthStateService } from './oauth/oauth-state.service';
import { PasswordService } from './password.service';
import { SessionService } from './session.service';

@Module({
  imports: [MailModule],
  controllers: [AuthController, OAuthController],
  providers: [
    AuthService,
    OAuthService,
    OAuthStateService,
    PasswordService,
    SessionService,
    { provide: OAUTH_ENDPOINTS, useValue: DEFAULT_OAUTH_ENDPOINTS },
  ],
  exports: [OAUTH_ENDPOINTS, OAuthStateService, PasswordService, SessionService],
})
export class AuthModule {}
