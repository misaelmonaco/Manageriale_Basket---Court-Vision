import { Injectable, Logger, ServiceUnavailableException, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHmac, timingSafeEqual } from "node:crypto";

export type ResendWebhookHeaders = {
  svixId?: string;
  svixTimestamp?: string;
  svixSignature?: string;
};

export type ResendWebhookPayload = {
  type?: string;
  created_at?: string;
  data?: {
    email_id?: string;
    from?: string;
    to?: string[];
    subject?: string;
    bounce?: {
      type?: string;
      subType?: string;
      message?: string;
    };
    failed?: {
      reason?: string;
    };
  };
};

const TOLERANCE_SECONDS = 300;

@Injectable()
export class MailWebhookService {
  private readonly logger = new Logger(MailWebhookService.name);

  constructor(private readonly config: ConfigService) {}

  verifyAndHandle(
    rawBody: Buffer | string | undefined,
    headers: ResendWebhookHeaders,
    payload: ResendWebhookPayload,
  ) {
    const secret = this.config.get<string>("RESEND_WEBHOOK_SECRET")?.trim();
    if (!secret) {
      throw new ServiceUnavailableException("Resend webhook secret is not configured.");
    }

    const { svixId, svixTimestamp, svixSignature } = headers;
    if (!rawBody || (!Buffer.isBuffer(rawBody) && typeof rawBody !== "string") || !svixId || !svixTimestamp || !svixSignature) {
      throw new UnauthorizedException("Missing webhook signature headers.");
    }

    const timestampSeconds = Number(svixTimestamp);
    const nowSeconds = Math.floor(Date.now() / 1000);
    if (!Number.isInteger(timestampSeconds) || Math.abs(nowSeconds - timestampSeconds) > TOLERANCE_SECONDS) {
      throw new UnauthorizedException("Webhook timestamp outside tolerance.");
    }

    const raw = Buffer.isBuffer(rawBody) ? rawBody.toString("utf8") : rawBody;
    const secretBytes = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
    const expected = createHmac("sha256", secretBytes)
      .update(`${svixId}.${svixTimestamp}.${raw}`)
      .digest("base64");
    const expectedBuf = Buffer.from(expected);

    const matched = svixSignature
      .trim()
      .split(/\s+/)
      .filter((token) => token.startsWith("v1,"))
      .some((token) => {
        const candidate = Buffer.from(token.slice(3));
        return candidate.length === expectedBuf.length && timingSafeEqual(candidate, expectedBuf);
      });

    if (!matched) {
      throw new UnauthorizedException("Invalid webhook signature.");
    }

    const type = payload?.type ?? "unknown";
    const emailId = payload?.data?.email_id ?? null;
    const to = Array.isArray(payload?.data?.to) ? payload.data.to.join(", ") : "unknown";
    const subject = payload?.data?.subject ?? "(no subject)";

    if (type === "email.bounced" || type === "email.complained" || type === "email.failed") {
      const reason = payload?.data?.bounce?.message ?? payload?.data?.failed?.reason ?? payload?.data?.bounce?.type ?? "unspecified";
      this.logger.error(`Resend webhook ${type}: emailId=${emailId ?? "n/a"} to=${to} subject="${subject}" reason="${reason}"`);
    } else if (type === "email.delivery_delayed") {
      this.logger.warn(`Resend webhook ${type}: emailId=${emailId ?? "n/a"} to=${to} subject="${subject}"`);
    } else {
      this.logger.log(`Resend webhook ${type}: emailId=${emailId ?? "n/a"} to=${to} subject="${subject}"`);
    }

    return { received: true, type, emailId };
  }
}
