import { Module } from "@nestjs/common";
import { MailController } from "./mail.controller";
import { MailService } from "./mail.service";
import { MailWebhookService } from "./mail-webhook.service";

@Module({
  controllers: [MailController],
  providers: [MailService, MailWebhookService],
  exports: [MailService],
})
export class MailModule {}
