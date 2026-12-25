import { Module } from '@nestjs/common';
import { ENV } from '../../config/config.module';
import { createMailTransport, MAIL_TRANSPORT, MailService } from './mail.service';

@Module({
  providers: [
    MailService,
    { provide: MAIL_TRANSPORT, useFactory: createMailTransport, inject: [ENV] },
  ],
  exports: [MailService],
})
export class MailModule {}
