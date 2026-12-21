import { ConfigService } from "@nestjs/config";
import { MailService } from "./mail.service";

function serviceWith(values: Record<string, string | undefined>) {
  const config = {
    get: jest.fn((key: string) => values[key]),
    getOrThrow: jest.fn((key: string) => {
      const value = values[key];
      if (!value) throw new Error(`Missing config ${key}`);
      return value;
    }),
  } as unknown as ConfigService;

  return new MailService(config);
}

const baseResendConfig = {
  RESEND_API_KEY: "re_test_key",
  MAIL_FROM: "CourtVision <info@courtvisionmanager.pro>",
  MAIL_REPLY_TO: "support@courtvisionmanager.pro",
  MAIL_RETRY_DELAY_MS: "0",
  MAIL_MAX_ATTEMPTS: "3",
};

describe("MailService (Resend)", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it("sends reply_to, sanitized tags, and Idempotency-Key to Resend", async () => {
    const fetchMock = jest.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: "email_123" }), { status: 200 }),
    );
    global.fetch = fetchMock as typeof fetch;

    const service = serviceWith(baseResendConfig);
    const result = await service.send({
      to: "player@example.com",
      subject: "Verifica email",
      html: "<p>Ciao</p>",
      text: "Ciao",
      category: "email_verification",
      idempotencyKey: "verify-email:abc123",
      tags: [{ name: "club name", value: "Basket Roma!" }],
    });

    expect(result).toEqual({ sent: true, messageId: "email_123", attempts: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect((init.headers as Record<string, string>)["Idempotency-Key"]).toBe("verify-email:abc123");

    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({
      from: "CourtVision <info@courtvisionmanager.pro>",
      to: ["player@example.com"],
      reply_to: "support@courtvisionmanager.pro",
      tags: [
        { name: "category", value: "email_verification" },
        { name: "club_name", value: "Basket_Roma_" },
      ],
    });
  });

  it("retries transient 429 and 503 responses with the same idempotency key", async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(new Response("rate limited", { status: 429, headers: { "retry-after": "0" } }))
      .mockResolvedValueOnce(new Response("temporarily unavailable", { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "email_ok" }), { status: 200 }));
    global.fetch = fetchMock as typeof fetch;

    const service = serviceWith(baseResendConfig);
    const result = await service.send({
      to: "player@example.com",
      subject: "Test retry",
      html: "<p>Retry</p>",
      idempotencyKey: "idem-fixed",
    });

    expect(result).toEqual({ sent: true, messageId: "email_ok", attempts: 3 });
    expect(fetchMock).toHaveBeenCalledTimes(3);

    for (const call of fetchMock.mock.calls) {
      const init = call[1] as RequestInit;
      expect((init.headers as Record<string, string>)["Idempotency-Key"]).toBe("idem-fixed");
    }
  });

  it("does not retry permanent 403 errors", async () => {
    const fetchMock = jest.fn().mockResolvedValue(new Response("domain not verified", { status: 403 }));
    global.fetch = fetchMock as typeof fetch;

    const service = serviceWith(baseResendConfig);
    const result = await service.send({
      to: "player@example.com",
      subject: "Test permanent error",
      html: "<p>Fail</p>",
    });

    expect(result.sent).toBe(false);
    expect(result.attempts).toBe(1);
    expect(result.error).toContain("domain not verified");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("distinguishes full, sending-only, and invalid Resend keys in verifyTransport", async () => {
    const service = serviceWith(baseResendConfig);

    global.fetch = jest.fn().mockResolvedValue(new Response("[]", { status: 200 })) as typeof fetch;
    await expect(service.verifyTransport()).resolves.toEqual({
      ok: true,
      provider: "resend",
      scope: "full",
    });

    global.fetch = jest.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: "This API key is restricted to only send emails" }), { status: 401 }),
    ) as typeof fetch;
    await expect(service.verifyTransport()).resolves.toMatchObject({
      ok: true,
      provider: "resend",
      scope: "sending_only",
    });

    global.fetch = jest.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: "API key is invalid" }), { status: 401 }),
    ) as typeof fetch;
    await expect(service.verifyTransport()).resolves.toMatchObject({
      ok: false,
      provider: "resend",
    });
  });

  it("allows local dev SMTP sinks without credentials", () => {
    const mailpit = serviceWith({ SMTP_HOST: "mailpit", SMTP_PORT: "1025", MAIL_FROM: "dev@courtvision.local" });
    expect(mailpit.provider()).toBe("smtp");

    const remoteWithoutAuth = serviceWith({ SMTP_HOST: "smtps.aruba.it", MAIL_FROM: "info@courtvisionmanager.pro" });
    expect(remoteWithoutAuth.provider()).toBe("none");
  });
});
