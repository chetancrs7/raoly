import { Module } from '@nestjs/common';

import { GoogleModule } from '../google';
import { EmailController } from './email.controller';
import { EmailService } from './email.service';
import { EmailLogRepository } from './email-log.repository';
import { GmailService } from './gmail.service';

/** Sending email from the user's Gmail. Other modules import this and inject EmailService. */
@Module({
  imports: [GoogleModule],
  controllers: [EmailController],
  providers: [EmailService, EmailLogRepository, GmailService],
  exports: [EmailService],
})
export class EmailModule {}
