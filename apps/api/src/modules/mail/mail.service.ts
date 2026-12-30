import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { randomUUID } from "node:crypto";
import nodemailer from "nodemailer";

export type MailCategory =
  | "email_verification"
  | "password_reset"
  | "assignment"
  | "payment_reminder"
  | "training"
  | "test";

export type MailTag = { name: string; value: string };

export type SendMailInput = {
  to: string;
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
  category?: MailCategory;
  idempotencyKey?: string;
  tags?: MailTag[];
};

/** `error` carries the provider's own reason, for diagnostics endpoints and logs. */
export type SendMailResult = {
  sent: boolean;
  messageId?: string;
  attempts?: number;
  error?: string;
};

type MailProvider = "resend" | "smtp" | "none";

export type VerifyTransportResult = {
  ok: boolean;
  provider: MailProvider;
  scope?: "full" | "sending_only";
  note?: string;
  error?: string;
};

const LOCAL_SMTP_HOSTS = new Set(["localhost", "127.0.0.1", "mailpit", "mailhog"]);
const TRANSIENT_SMTP_CODES = new Set(["ETIMEDOUT", "ECONNRESET", "EAI_AGAIN", "ESOCKET", "ECONNECTION"]);
const MAX_RETRY_AFTER_MS = 5_000;

/**
 * Node hides the useful part of a network failure in `code`/`errno`, so both
 * are surfaced: ETIMEDOUT on an SMTP port almost always means the host blocks
 * outbound SMTP, which no amount of configuration will fix.
 */
function describeError(error: unknown) {
  if (error instanceof Error) {
    const code = (error as NodeJS.ErrnoException).code;
    return code ? `${code}: ${error.message}` : error.message;
  }
  return String(error);
}

function sanitizeTagValue(value: string) {
  return value.trim().replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 256);
}

function parseRetryAfterMs(header: string | null) {
  if (!header) return null;
  const seconds = Number(header.trim());
  if (!Number.isFinite(seconds) || seconds < 0) return null;
  return Math.min(Math.round(seconds * 1000), MAX_RETRY_AFTER_MS);
}

function sleep(ms: number) {
  if (ms <= 0) return Promise.resolve();
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

function isTransientSmtpError(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const err = error as { code?: string; responseCode?: number };
  if (err.code === "EAUTH") return false;
  if (typeof err.responseCode === "number") {
    return err.responseCode >= 400 && err.responseCode < 500;
  }
  return Boolean(err.code && TRANSIENT_SMTP_CODES.has(err.code));
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly config: ConfigService) {}

  /**
   * Which transport will actually be used.
   *
   * HTTP is the default when an API key is present because most PaaS free
   * tiers (Render included) block outbound SMTP ports, so nodemailer can only
   * time out there. MAIL_PROVIDER forces one transport explicitly.
   */
  provider(): MailProvider {
    const forced = this.config.get<string>("MAIL_PROVIDER")?.trim().toLowerCase();
    if (forced === "resend") return this.hasResendConfig() ? "resend" : "none";
    if (forced === "smtp") return this.hasSmtpConfig() ? "smtp" : "none";

    if (this.hasResendConfig()) return "resend";
    if (this.hasSmtpConfig()) return "smtp";
    return "none";
  }

  isConfigured() {
    return this.provider() !== "none";
  }

  hasWebhookSecret() {
    return Boolean(this.config.get<string>("RESEND_WEBHOOK_SECRET")?.trim());
  }

  async send(input: SendMailInput): Promise<SendMailResult> {
    const provider = this.provider();

    if (provider === "resend") return this.sendWithResend(input);
    if (provider === "smtp") return this.sendWithSmtp(input);

    const reason = "No mail provider is configured.";
    this.logger.warn(`${reason} Email "${input.subject}" was not sent.`);
    return { sent: false, attempts: 0, error: reason };
  }

  /**
   * Opens a connection (SMTP) or validates the credentials without sending an
   * email, so an operator can tell a broken transport from a rejected message.
   */
  async verifyTransport(): Promise<VerifyTransportResult> {
    const provider = this.provider();
    if (provider === "none") {
      return { ok: false, provider, error: "No mail provider is configured." };
    }

    if (provider === "resend") {
      // Resend has no dedicated ping, so the key is checked against a cheap
      // authenticated read. Sending-only keys return 401/403 here by design.
      try {
        const response = await fetch("https://api.resend.com/domains", {
          headers: { Authorization: `Bearer ${this.config.getOrThrow<string>("RESEND_API_KEY")}` },
          signal: AbortSignal.timeout(10_000),
        });
        if (response.ok) {
          return { ok: true, provider, scope: "full" };
        }
        const body = await response.text();
        if ((response.status === 401 || response.status === 403) && /restricted|only send/i.test(body)) {
          return {
            ok: true,
            provider,
            scope: "sending_only",
            note: "API key is restricted to sending emails; run POST /api/v1/health/mail/test to verify end-to-end delivery.",
          };
        }
        return { ok: false, provider, error: `Resend returned ${response.status}: ${body}` };
      } catch (error) {
        return { ok: false, provider, error: describeError(error) };
      }
    }

    const transporter = this.smtpTransporter();
    try {
      await transporter.verify();
      return { ok: true, provider };
    } catch (error) {
      return { ok: false, provider, error: describeError(error) };
    } finally {
      transporter.close();
    }
  }

  private async sendWithResend(input: SendMailInput): Promise<SendMailResult> {
    // Plain HTTPS on port 443, so it works on hosts that block SMTP egress.
    const maxAttempts = this.maxAttempts();
    const baseDelayMs = this.retryBaseDelayMs();
    const idempotencyKey = input.idempotencyKey?.trim() || randomUUID();
    const replyTo = this.replyToAddress(input.replyTo);
    const tags = this.buildTags(input);

    const payload: Record<string, unknown> = {
      from: this.fromAddress(),
      to: [input.to],
      subject: input.subject,
      html: input.html,
      text: input.text,
    };
    if (replyTo) payload.reply_to = replyTo;
    if (tags.length) payload.tags = tags;

    let lastError = "Resend request failed.";

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15_000);

      try {
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${this.config.getOrThrow<string>("RESEND_API_KEY")}`,
            "Content-Type": "application/json",
            "Idempotency-Key": idempotencyKey,
          },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });

        if (response.ok) {
          let messageId: string | undefined;
          try {
            const body = (await response.json()) as { id?: unknown };
            if (typeof body?.id === "string") messageId = body.id;
          } catch {
            // Keep send marked as successful even if the body is empty or non-JSON.
          }
          return { sent: true, messageId, attempts: attempt };
        }

        const bodyText = await response.text();
        lastError = `Resend rejected the email (${response.status}): ${bodyText}`;
        const retryable = response.status === 429 || response.status >= 500;

        if (!retryable || attempt === maxAttempts) {
          this.logger.error(`${lastError} (attempt ${attempt}/${maxAttempts})`);
          return { sent: false, attempts: attempt, error: lastError };
        }

        const delayMs = parseRetryAfterMs(response.headers.get("retry-after")) ?? baseDelayMs * 2 ** (attempt - 1);
        this.logger.warn(`${lastError}. Retrying in ${delayMs}ms (attempt ${attempt}/${maxAttempts}).`);
        await sleep(delayMs);
      } catch (error) {
        lastError = describeError(error);
        if (attempt === maxAttempts) {
          this.logger.error(`Resend request failed after ${attempt} attempts: ${lastError}`, error);
          return { sent: false, attempts: attempt, error: lastError };
        }
        const delayMs = baseDelayMs * 2 ** (attempt - 1);
        this.logger.warn(`Resend request failed (${lastError}). Retrying in ${delayMs}ms (attempt ${attempt}/${maxAttempts}).`);
        await sleep(delayMs);
      } finally {
        clearTimeout(timeout);
      }
    }

    return { sent: false, attempts: maxAttempts, error: lastError };
  }

  private smtpTransporter() {
    const port = Number(this.config.get<string>("SMTP_PORT") ?? 465);
    // If SMTP_SECURE is not set, infer it from the port:
    // 465 = implicit TLS (secure: true), 587/25 = STARTTLS (secure: false).
    const secureRaw = this.config.get<string>("SMTP_SECURE");
    const secure = secureRaw === undefined || secureRaw === "" ? port === 465 : secureRaw !== "false";
    const user = this.config.get<string>("SMTP_USER")?.trim();
    const pass = this.config.get<string>("SMTP_PASSWORD");

    return nodemailer.createTransport({
      host: this.config.getOrThrow<string>("SMTP_HOST"),
      port,
      secure,
      ...(user && pass ? { auth: { user, pass } } : {}),
      // Fail fast instead of hanging the HTTP request if the SMTP host
      // is unreachable (e.g. blocked port on the hosting provider).
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
  }

  private async sendWithSmtp(input: SendMailInput): Promise<SendMailResult> {
    const maxAttempts = this.maxAttempts();
    const baseDelayMs = this.retryBaseDelayMs();
    const replyTo = this.replyToAddress(input.replyTo);
    let lastError = "SMTP send failed.";

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const transporter = this.smtpTransporter();
      try {
        const info = await transporter.sendMail({
          from: this.fromAddress(),
          to: input.to,
          subject: input.subject,
          html: input.html,
          text: input.text,
          ...(replyTo ? { replyTo } : {}),
        });
        return { sent: true, messageId: info.messageId, attempts: attempt };
      } catch (error) {
        lastError = describeError(error);
        const retryable = isTransientSmtpError(error);
        if (!retryable || attempt === maxAttempts) {
          this.logger.error(`SMTP send failed after ${attempt} attempts: ${lastError}`, error);
          return { sent: false, attempts: attempt, error: lastError };
        }
        const delayMs = baseDelayMs * 2 ** (attempt - 1);
        this.logger.warn(`SMTP send failed (${lastError}). Retrying in ${delayMs}ms (attempt ${attempt}/${maxAttempts}).`);
        await sleep(delayMs);
      } finally {
        transporter.close();
      }
    }

    return { sent: false, attempts: maxAttempts, error: lastError };
  }

  private hasResendConfig() {
    return Boolean(this.config.get<string>("RESEND_API_KEY") && this.fromAddress());
  }

  private hasSmtpConfig() {
    const host = this.config.get<string>("SMTP_HOST")?.trim();
    if (!host || !this.fromAddress()) return false;
    if (LOCAL_SMTP_HOSTS.has(host.toLowerCase())) return true;
    return Boolean(this.config.get<string>("SMTP_USER") && this.config.get<string>("SMTP_PASSWORD"));
  }

  private fromAddress() {
    return this.config.get<string>("MAIL_FROM") ?? this.config.get<string>("SMTP_FROM") ?? this.config.get<string>("SMTP_USER");
  }

  private replyToAddress(override?: string) {
    return override?.trim() || this.config.get<string>("MAIL_REPLY_TO")?.trim() || undefined;
  }

  private buildTags(input: SendMailInput): MailTag[] {
    const rawTags: MailTag[] = [];
    if (input.category) rawTags.push({ name: "category", value: input.category });
    if (input.tags?.length) rawTags.push(...input.tags);

    return rawTags
      .map((tag) => ({ name: sanitizeTagValue(tag.name), value: sanitizeTagValue(tag.value) }))
      .filter((tag) => Boolean(tag.name && tag.value));
  }

  private maxAttempts() {
    const raw = Number(this.config.get("MAIL_MAX_ATTEMPTS") ?? 3);
    if (!Number.isFinite(raw)) return 3;
    return Math.min(5, Math.max(1, Math.trunc(raw)));
  }

  private retryBaseDelayMs() {
    const raw = this.config.get("MAIL_RETRY_DELAY_MS");
    if (raw === undefined || raw === null || raw === "") return 500;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0) return 500;
    return Math.trunc(parsed);
  }
}
