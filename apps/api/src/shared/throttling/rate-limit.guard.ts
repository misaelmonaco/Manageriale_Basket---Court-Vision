import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Request } from "express";
import { RATE_LIMIT_KEY, RateLimitOptions } from "./rate-limit.decorator";

/**
 * An account also has its own budget, shared by every address, so changing IP
 * does not give unlimited attempts. It is wider than the per-address one to
 * make locking somebody else out harder.
 */
const ACCOUNT_LIMIT_MULTIPLIER = 5;

type Bucket = { count: number; expiresAt: number };

/**
 * Small in-memory fixed-window rate limiter for the unauthenticated endpoints
 * (login, register, refresh, resend verification). State is per process: with
 * more than one API instance, swap the map for a shared Redis store.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly buckets = new Map<string, Bucket>();
  private lastSweep = Date.now();

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const options = this.reflector.getAllAndOverride<RateLimitOptions>(RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass()
    ]);
    if (!options) return true;

    const request = context.switchToHttp().getRequest<Request>();
    const route = `${context.getClass().name}.${context.getHandler().name}`;
    const account = options.perEmail ? this.accountOf(request) : undefined;
    const now = Date.now();
    this.sweep(now);

    this.consume([route, "ip", this.clientIp(request), account ?? ""].join("|"), options.limit, options.windowSeconds, now);
    if (account) {
      this.consume([route, "account", account].join("|"), options.limit * ACCOUNT_LIMIT_MULTIPLIER, options.windowSeconds, now);
    }
    return true;
  }

  private consume(key: string, limit: number, windowSeconds: number, now: number) {
    const bucket = this.buckets.get(key);
    if (!bucket || bucket.expiresAt <= now) {
      this.buckets.set(key, { count: 1, expiresAt: now + windowSeconds * 1000 });
      return;
    }

    bucket.count += 1;
    if (bucket.count > limit) {
      const retryAfter = Math.ceil((bucket.expiresAt - now) / 1000);
      throw new HttpException(
        `Too many requests. Try again in ${retryAfter} second(s).`,
        HttpStatus.TOO_MANY_REQUESTS
      );
    }
  }

  private accountOf(request: Request) {
    const body = request.body as { identifier?: unknown; email?: unknown } | undefined;
    const account = body?.identifier ?? body?.email;
    return typeof account === "string" ? account.trim().toLowerCase() || undefined : undefined;
  }

  private clientIp(request: Request) {
    // Cloudflare, in front of Render, overwrites this header with the address it
    // actually sees. The first x-forwarded-for entry can be forged by the
    // client, so it is only the fallback.
    const cloudflare = request.header("cf-connecting-ip")?.trim();
    if (cloudflare) return cloudflare;

    const forwarded = request.header("x-forwarded-for");
    const first = forwarded?.split(",")[0]?.trim();
    return first || request.ip || "unknown";
  }

  private sweep(now: number) {
    if (now - this.lastSweep < 60_000) return;
    this.lastSweep = now;
    for (const [key, bucket] of this.buckets) {
      if (bucket.expiresAt <= now) this.buckets.delete(key);
    }
  }
}
