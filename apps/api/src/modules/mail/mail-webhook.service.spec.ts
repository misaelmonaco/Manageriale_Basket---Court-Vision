import { ServiceUnavailableException, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHmac } from "node:crypto";
import { MailWebhookService } from "./mail-webhook.service";

const RAW_SECRET = Buffer.from("super-secret-resend-webhook-key").toString("base64");
const WEBHOOK_SECRET = `whsec_${RAW_SECRET}`;

function serviceWith(secret?: string) {
  const config = {
    get: jest.fn((key: string) => (key === "RESEND_WEBHOOK_SECRET" ? secret : undefined)),
  } as unknown as ConfigService;

  return new MailWebhookService(config);
}

function sign(svixId: string, svixTimestamp: string, rawBody: string, secret = WEBHOOK_SECRET) {
  const secretBytes = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const digest = createHmac("sha256", secretBytes)
    .update(`${svixId}.${svixTimestamp}.${rawBody}`)
    .digest("base64");
  return `v1,${digest}`;
}

describe("MailWebhookService", () => {
  const payload = {
    type: "email.bounced",
    created_at: new Date().toISOString(),
    data: {
      email_id: "email_abc",
      to: ["bounce@example.com"],
      subject: "Quota scaduta",
      bounce: { message: "Mailbox does not exist" },
    },
  };
  const rawBody = JSON.stringify(payload);

  it("accepts a valid Svix signature and returns delivery metadata", () => {
    const service = serviceWith(WEBHOOK_SECRET);
    const svixId = "msg_123";
    const svixTimestamp = String(Math.floor(Date.now() / 1000));
    const svixSignature = sign(svixId, svixTimestamp, rawBody);

    const result = service.verifyAndHandle(
      Buffer.from(rawBody, "utf8"),
      { svixId, svixTimestamp, svixSignature },
      payload,
    );

    expect(result).toEqual({
      received: true,
      type: "email.bounced",
      emailId: "email_abc",
    });
  });

  it("rejects tampered bodies and wrong signatures", () => {
    const service = serviceWith(WEBHOOK_SECRET);
    const svixId = "msg_123";
    const svixTimestamp = String(Math.floor(Date.now() / 1000));
    const svixSignature = sign(svixId, svixTimestamp, rawBody);

    expect(() =>
      service.verifyAndHandle(
        Buffer.from(`${rawBody} `, "utf8"),
        { svixId, svixTimestamp, svixSignature },
        payload,
      ),
    ).toThrow(UnauthorizedException);

    expect(() =>
      service.verifyAndHandle(
        Buffer.from(rawBody, "utf8"),
        { svixId, svixTimestamp, svixSignature: "v1,invalidSignatureValue==" },
        payload,
      ),
    ).toThrow(UnauthorizedException);
  });

  it("rejects expired timestamps outside the 5-minute tolerance", () => {
    const service = serviceWith(WEBHOOK_SECRET);
    const svixId = "msg_old";
    const oldTimestamp = String(Math.floor(Date.now() / 1000) - 600);
    const svixSignature = sign(svixId, oldTimestamp, rawBody);

    expect(() =>
      service.verifyAndHandle(
        Buffer.from(rawBody, "utf8"),
        { svixId, svixTimestamp: oldTimestamp, svixSignature },
        payload,
      ),
    ).toThrow(UnauthorizedException);
  });

  it("fails with 503 when RESEND_WEBHOOK_SECRET is not configured", () => {
    const service = serviceWith(undefined);
    const svixTimestamp = String(Math.floor(Date.now() / 1000));

    expect(() =>
      service.verifyAndHandle(
        Buffer.from(rawBody, "utf8"),
        { svixId: "msg_1", svixTimestamp, svixSignature: "v1,abc" },
        payload,
      ),
    ).toThrow(ServiceUnavailableException);
  });
});
