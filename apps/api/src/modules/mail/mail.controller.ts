import { Body, Controller, Headers, HttpCode, HttpStatus, Post, RawBodyRequest, Req } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Request } from "express";
import { Public } from "../../shared/auth/public.decorator";
import { RateLimit } from "../../shared/throttling/rate-limit.decorator";
import { MailWebhookService, ResendWebhookPayload } from "./mail-webhook.service";

function headerValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

@ApiTags("Mail")
@Controller("mail")
export class MailController {
  constructor(private readonly webhooks: MailWebhookService) {}

  @Public()
  @RateLimit({ limit: 120, windowSeconds: 60 })
  @Post("webhooks/resend")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Receive Resend delivery webhooks (verified via Svix HMAC)" })
  handleResendWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers("svix-id") svixId: string | string[] | undefined,
    @Headers("svix-timestamp") svixTimestamp: string | string[] | undefined,
    @Headers("svix-signature") svixSignature: string | string[] | undefined,
    @Body() payload: Record<string, unknown>,
  ) {
    return this.webhooks.verifyAndHandle(
      req.rawBody,
      {
        svixId: headerValue(svixId),
        svixTimestamp: headerValue(svixTimestamp),
        svixSignature: headerValue(svixSignature),
      },
      payload as ResendWebhookPayload,
    );
  }
}
