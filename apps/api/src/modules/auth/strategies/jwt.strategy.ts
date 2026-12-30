import { Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PassportStrategy } from "@nestjs/passport";
import { ExtractJwt, Strategy } from "passport-jwt";
import { PrismaService } from "../../../prisma/prisma.service";
import { RequestUser } from "../../../shared/auth/request-user.type";

type AccessTokenPayload = RequestUser & { purpose?: string; sessionVersion?: number };

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>("JWT_ACCESS_SECRET")
    });
  }

  /**
   * The account is read on every request, so that deleting it, resetting its
   * password or changing its club takes effect at once, not when the token expires.
   */
  async validate(payload: AccessTokenPayload): Promise<RequestUser> {
    if (payload.purpose === "onboarding" || !payload.role || !payload.sub) {
      throw new UnauthorizedException("Onboarding completion required.");
    }
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { organizationId: true, email: true, role: true, isActive: true, sessionVersion: true },
    });
    if (!user?.isActive || user.sessionVersion !== payload.sessionVersion) {
      throw new UnauthorizedException("Session is no longer valid.");
    }
    return { sub: payload.sub, organizationId: user.organizationId, email: user.email, role: user.role };
  }
}
