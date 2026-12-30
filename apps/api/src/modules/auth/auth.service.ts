import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService, JwtSignOptions } from "@nestjs/jwt";
import { ProfileAssignmentStatus, Role, User } from "@prisma/client";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import * as bcrypt from "bcrypt";
import { PrismaService } from "../../prisma/prisma.service";
import { RequestUser } from "../../shared/auth/request-user.type";
import { isEmailVerificationRequired } from "../../shared/config/email-verification";
import { TenantService } from "../../shared/tenant/tenant.service";
import { MailService } from "../mail/mail.service";
import {
  passwordResetTemplate,
  verifyEmailTemplate,
} from "../mail/mail.templates";
import { CompleteOnboardingDto } from "./dto/complete-onboarding.dto";
import { RegisterDto } from "./dto/register.dto";

type TokenLifetime = NonNullable<JwtSignOptions["expiresIn"]>;

type JwtPayload = {
  sub: string;
  organizationId: string | null;
  email: string | null;
  role: Role;
  sessionVersion: number;
};

type OnboardingJwtPayload = {
  sub: string;
  purpose: "onboarding";
};

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly tenant: TenantService,
    private readonly mail: MailService,
  ) {}

  async register(dto: RegisterDto) {
    this.assertEmailVerificationReady();

    if (dto.role === Role.SUPER_ADMIN) {
      throw new ForbiddenException(
        "SUPER_ADMIN registration is not available from the public registration form.",
      );
    }

    if (dto.role === Role.PARENT) {
      throw new ForbiddenException(
        "Parent registration is not available from the public registration form.",
      );
    }

    const email = dto.email.trim().toLowerCase();
    const username = dto.username.trim().toLowerCase();
    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email: { equals: email, mode: "insensitive" } },
          { username: { equals: username, mode: "insensitive" } },
        ],
      },
    });
    if (existing?.email?.toLowerCase() === email)
      throw new ConflictException("A user with this email already exists.");
    if (existing?.username?.toLowerCase() === username)
      throw new ConflictException("A user with this username already exists.");

    const passwordHash = await this.hashSecret(dto.password);
    const userProfile = {
      username,
      birthDate: new Date(dto.birthDate),
      firstName: dto.firstName?.trim() || username,
      lastName: dto.lastName?.trim() ?? "",
    };

    if (dto.role === Role.PLAYER || dto.role === Role.COACH) {
      // A slug is public information, so it must never grant membership: these
      // profiles stay unassigned until a director assigns them.
      const assignmentStatus = ProfileAssignmentStatus.UNASSIGNED;

      const user = await this.prisma.$transaction(async (tx) => {
        const createdUser = await tx.user.create({
          data: {
            email,
            passwordHash,
            mustCompleteOnboarding: false,
            ...userProfile,
            role: dto.role,
          },
        });

        if (dto.role === Role.PLAYER) {
          await tx.player.create({
            data: {
              userId: createdUser.id,
              birthDate: new Date(dto.birthDate),
              jerseyNumber: dto.jerseyNumber,
              assignmentStatus,
            },
          });
        }

        if (dto.role === Role.COACH) {
          await tx.coach.create({
            data: {
              userId: createdUser.id,
              licenseNumber: dto.licenseNumber,
              assignmentStatus,
            },
          });
        }

        return createdUser;
      });

      return this.registrationResponse(user, {
        assignedToOrganization: false,
        assignmentStatus,
        organizationSlug: null,
      });
    }

    const requestedDirectorSlug = dto.organizationSlug?.trim();
    const existingDirectorOrganization = requestedDirectorSlug
      ? await this.prisma.organization.findUnique({
          where: { slug: requestedDirectorSlug },
        })
      : null;

    // Public registration only ever creates a new organization. Joining an
    // existing one as DIRECTOR would hand the whole tenant to a stranger.
    if (existingDirectorOrganization) {
      throw new ConflictException(
        "Esiste già una società con questo slug. Scegline un altro.",
      );
    }

    const organizationName =
      dto.organizationName?.trim() || `Organizzazione di ${username}`;
    const organizationSlug = await this.uniqueOrganizationSlug(
      dto.organizationSlug?.trim() || username,
    );

    const user = await this.prisma.$transaction(async (tx) => {
      const organization = await tx.organization.create({
        data: {
          name: organizationName,
          slug: organizationSlug,
        },
      });

      return tx.user.create({
        data: {
          organizationId: organization.id,
          email,
          passwordHash,
          ...userProfile,
          role: Role.DIRECTOR,
        },
      });
    });

    return this.registrationResponse(user, {
      assignedToOrganization: true,
      assignmentStatus: ProfileAssignmentStatus.ASSIGNED,
      organizationSlug,
    });
  }

  async login(identifierOrEmail: string, password: string) {
    const raw = identifierOrEmail.trim();
    if (!raw) {
      throw new BadRequestException("Inserisci email o username.");
    }

    const user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email: { equals: raw, mode: "insensitive" } },
          { username: { equals: raw, mode: "insensitive" } },
        ],
      },
    });
    if (!user || !user.isActive)
      throw new UnauthorizedException("Invalid credentials.");

    const isValid = await bcrypt.compare(password, user.passwordHash);
    if (!isValid) throw new UnauthorizedException("Invalid credentials.");

    if (user.mustCompleteOnboarding) {
      const onboardingToken = await this.jwt.signAsync(
        { sub: user.id, purpose: "onboarding" } satisfies OnboardingJwtPayload,
        {
          secret: this.config.getOrThrow<string>("JWT_ACCESS_SECRET"),
          expiresIn: "30m",
        },
      );
      return {
        requiresOnboarding: true as const,
        onboardingToken,
        user: {
          id: user.id,
          organizationId: user.organizationId,
          username: user.username,
          email: user.email,
          role: user.role,
          firstName: user.firstName,
          lastName: user.lastName,
        },
      };
    }

    if (!user.email) {
      throw new UnauthorizedException("Account setup incomplete.");
    }

    if (!user.emailVerifiedAt) {
      // A recent verification email is still valid: resending on every login
      // attempt would let anyone flood the address with mail.
      const throttled = await this.isWithinResendCooldown(user.id);
      const verification = throttled
        ? { sent: true }
        : await this.sendVerificationEmail(user);
      if (!verification.sent && !this.strictEmailVerification()) {
        // Email delivery is unavailable and verification is not enforced:
        // auto-verify so the user is not locked out of their account.
        this.logger.warn(
          `Auto-verifying user ${user.id} at login: the verification email could not be sent and EMAIL_VERIFICATION_REQUIRED is not enabled.`,
        );
        await this.prisma.user.update({
          where: { id: user.id },
          data: { emailVerifiedAt: new Date() },
        });
      } else {
        throw new UnauthorizedException(
          !verification.sent
            ? "Email not verified and the verification email could not be sent. Please try again later."
            : throttled
              ? "Email not verified. Check the verification email we already sent you."
              : "Email not verified. We sent you a new verification email.",
        );
      }
    }

    await this.prisma.refreshToken.updateMany({
      where: {
        userId: user.id,
        revokedAt: null,
        expiresAt: { lt: new Date() },
      },
      data: { revokedAt: new Date() },
    });

    return this.issueSession(user);
  }

  async completeOnboarding(dto: CompleteOnboardingDto) {
    this.assertEmailVerificationReady();

    let payload: OnboardingJwtPayload;
    try {
      payload = await this.jwt.verifyAsync<OnboardingJwtPayload>(
        dto.onboardingToken,
        {
          secret: this.config.getOrThrow<string>("JWT_ACCESS_SECRET"),
        },
      );
    } catch {
      throw new UnauthorizedException(
        "Sessione di primo accesso scaduta. Effettua nuovamente il login.",
      );
    }

    if (payload.purpose !== "onboarding" || !payload.sub) {
      throw new UnauthorizedException(
        "Sessione di primo accesso scaduta. Effettua nuovamente il login.",
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
    });
    if (!user || !user.isActive) {
      throw new UnauthorizedException("Invalid credentials.");
    }
    if (!user.mustCompleteOnboarding) {
      throw new BadRequestException(
        "Iscrizione già completata. Effettua il login.",
      );
    }

    const username = dto.username.trim().toLowerCase();
    const email = dto.email.trim().toLowerCase();

    if (await bcrypt.compare(dto.password, user.passwordHash)) {
      throw new BadRequestException(
        "La nuova password deve essere diversa da quella temporanea.",
      );
    }

    const conflict = await this.prisma.user.findFirst({
      where: {
        id: { not: user.id },
        OR: [
          { email: { equals: email, mode: "insensitive" } },
          { username: { equals: username, mode: "insensitive" } },
        ],
      },
    });
    if (conflict?.email?.toLowerCase() === email) {
      throw new ConflictException(
        "Esiste già un account registrato con questa email.",
      );
    }
    if (conflict?.username?.toLowerCase() === username) {
      throw new ConflictException("Questo username è già in uso.");
    }

    const passwordHash = await this.hashSecret(dto.password);
    const updatedUser = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: user.id },
        data: {
          username,
          email,
          passwordHash,
          emailVerifiedAt: null,
          mustCompleteOnboarding: false,
          sessionVersion: { increment: 1 },
        },
      });
      await tx.refreshToken.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return updated;
    });

    const emailVerification = await this.sendVerificationEmail(updatedUser);
    if (!emailVerification.sent && !this.strictEmailVerification()) {
      this.logger.warn(
        `Auto-verifying user ${updatedUser.id} after onboarding: the verification email could not be sent and EMAIL_VERIFICATION_REQUIRED is not enabled.`,
      );
      await this.prisma.user.update({
        where: { id: updatedUser.id },
        data: { emailVerifiedAt: new Date() },
      });
    }

    return {
      success: true,
      requiresEmailVerification:
        emailVerification.sent || this.strictEmailVerification(),
      emailVerificationSent: emailVerification.sent,
      email,
      username,
    };
  }

  async refresh(refreshToken: string) {
    const payload = await this.verifyRefreshToken(refreshToken);
    const stored = await this.prisma.refreshToken.findFirst({
      where: {
        userId: payload.sub,
        tokenHash: this.refreshTokenDigest(refreshToken),
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
    });

    if (!stored) {
      throw new ForbiddenException("Refresh token is invalid or expired.");
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
    });
    if (!user || !user.isActive)
      throw new ForbiddenException("User is disabled or no longer exists.");

    // Conditional update: of two simultaneous requests with the same token,
    // only one can consume it.
    const consumed = await this.prisma.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (consumed.count !== 1) {
      throw new ForbiddenException("Refresh token is invalid or expired.");
    }
    return this.issueSession(user);
  }

  async logout(refreshToken: string) {
    const payload = await this.verifyRefreshToken(refreshToken);
    await this.prisma.refreshToken.updateMany({
      where: { userId: payload.sub, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await this.prisma.user.updateMany({
      where: { id: payload.sub },
      data: { sessionVersion: { increment: 1 } },
    });
    return { success: true };
  }

  async verifyEmail(token: string) {
    const [selector, secret] = token.split(".");
    if (!selector || !secret) {
      throw new ForbiddenException("Verification link is invalid or expired.");
    }

    const candidate = await this.prisma.emailVerificationToken.findUnique({
      where: { selector },
      include: { user: true },
    });

    if (
      !candidate ||
      candidate.usedAt ||
      candidate.expiresAt <= new Date() ||
      !(await bcrypt.compare(secret, candidate.tokenHash))
    ) {
      throw new ForbiddenException("Verification link is invalid or expired.");
    }

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: candidate.userId },
        data: { emailVerifiedAt: candidate.user.emailVerifiedAt ?? new Date() },
      }),
      this.prisma.emailVerificationToken.updateMany({
        where: { userId: candidate.userId, usedAt: null },
        data: { usedAt: new Date() },
      }),
    ]);

    return { success: true };
  }

  async resendVerification(identifierOrEmail: string) {
    const raw = identifierOrEmail.trim();
    if (!raw) return { success: true };

    const user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email: { equals: raw, mode: "insensitive" } },
          { username: { equals: raw, mode: "insensitive" } },
        ],
      },
    });
    // Always answer with a success envelope so the endpoint cannot be used to
    // enumerate registered email addresses.
    if (!user || !user.email || user.emailVerifiedAt) return { success: true };
    if (await this.isWithinResendCooldown(user.id)) return { success: true };
    await this.sendVerificationEmail(user);
    return { success: true };
  }

  /**
   * Always resolves to a success envelope: a different answer for unknown or
   * already-verified addresses would turn this into an account oracle.
   */
  async requestPasswordReset(email: string) {
    const normalized = email.trim().toLowerCase();
    const user = await this.prisma.user.findFirst({
      where: { email: { equals: normalized, mode: "insensitive" } },
    });
    if (!user || !user.isActive || !user.email) return { success: true };

    const recent = await this.prisma.passwordResetToken.count({
      where: { userId: user.id, createdAt: { gt: this.verificationCooldownDate() } },
    });
    if (recent > 0) return { success: true };

    const selector = randomBytes(16).toString("hex");
    const secret = randomBytes(32).toString("hex");
    const expiryMinutes = this.passwordResetExpiryMinutes();

    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        selector,
        tokenHash: await this.hashSecret(secret),
        expiresAt: new Date(Date.now() + 1000 * 60 * expiryMinutes),
      },
    });

    const resetUrl = this.frontendLink(`/reset-password?token=${selector}.${secret}`);
    const result = await this.mail.send({
      to: user.email,
      idempotencyKey: `password-reset:${selector}`,
      ...passwordResetTemplate(this.displayName(user), resetUrl, expiryMinutes),
    });

    if (!result.sent) {
      // Never leave a usable token behind for an email that was not delivered.
      await this.prisma.passwordResetToken.deleteMany({ where: { selector } });
      this.logger.error(`Password reset email for user ${user.id} could not be sent.`);
    }

    return { success: true };
  }

  async resetPassword(token: string, password: string) {
    const [selector, secret] = token.split(".");
    if (!selector || !secret) {
      throw new ForbiddenException("Reset link is invalid or expired.");
    }

    const candidate = await this.prisma.passwordResetToken.findUnique({
      where: { selector },
      include: { user: true },
    });

    if (
      !candidate ||
      candidate.usedAt ||
      candidate.expiresAt <= new Date() ||
      !candidate.user.isActive ||
      !(await bcrypt.compare(secret, candidate.tokenHash))
    ) {
      throw new ForbiddenException("Reset link is invalid or expired.");
    }

    const passwordHash = await this.hashSecret(password);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: candidate.userId },
        // Completing a reset proves control of the mailbox, so an account that
        // was still pending verification can be confirmed here too.
        data: {
          passwordHash,
          emailVerifiedAt: candidate.user.emailVerifiedAt ?? new Date(),
          sessionVersion: { increment: 1 },
        },
      }),
      // Burn every outstanding reset token and sign existing sessions out.
      this.prisma.passwordResetToken.updateMany({
        where: { userId: candidate.userId, usedAt: null },
        data: { usedAt: new Date() },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: candidate.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    return { success: true };
  }

  private passwordResetExpiryMinutes() {
    return Number(this.config.get("PASSWORD_RESET_EXPIRY_MINUTES") ?? 60);
  }

  private displayName(
    user: Pick<User, "firstName" | "lastName" | "email" | "username">,
  ) {
    return (
      [user.firstName, user.lastName].filter(Boolean).join(" ") ||
      user.email ||
      user.username ||
      "Utente"
    );
  }

  private frontendLink(path: string) {
    const frontendUrl = this.config.get<string>("FRONTEND_URL", "http://localhost:3000");
    return `${frontendUrl.replace(/\/$/, "")}${path}`;
  }

  private async isWithinResendCooldown(userId: string) {
    const recent = await this.prisma.emailVerificationToken.count({
      where: { userId, createdAt: { gt: this.verificationCooldownDate() } },
    });
    return recent > 0;
  }

  async me(userId: string) {
    return this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        id: true,
        organizationId: true,
        email: true,
        username: true,
        firstName: true,
        lastName: true,
        role: true,
        mustCompleteOnboarding: true,
        emailVerifiedAt: true,
        organization: {
          select: {
            name: true,
            slug: true,
          },
        },
      },
    });
  }

  async updateOwnPassword(
    userId: string,
    currentPassword: string,
    password: string,
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.isActive) {
      throw new UnauthorizedException("Invalid credentials.");
    }

    const isCurrentPasswordValid = await bcrypt.compare(
      currentPassword,
      user.passwordHash,
    );
    if (!isCurrentPasswordValid) {
      throw new UnauthorizedException("Current password is not correct.");
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash: await this.hashSecret(password),
        sessionVersion: { increment: 1 },
      },
    });

    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    return { success: true };
  }

  async updateUserPassword(
    admin: RequestUser,
    userId: string,
    password: string,
    organizationSlug?: string,
  ) {
    const target = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });

    if (admin.role !== Role.SUPER_ADMIN) {
      if (
        !admin.organizationId ||
        target.organizationId !== admin.organizationId
      ) {
        throw new ForbiddenException(
          "You can only update users in your organization.",
        );
      }
    } else if (target.organizationId) {
      const organizationId = await this.tenant.resolveForUserOrSlug(
        admin,
        organizationSlug,
      );
      if (target.organizationId !== organizationId) {
        throw new ForbiddenException(
          "User does not belong to the selected organization.",
        );
      }
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash: await this.hashSecret(password),
        sessionVersion: { increment: 1 },
      },
    });
    // Whoever knew the old password must not keep a working session.
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    return { success: true };
  }

  private async issueSession(
    user: User,
    profileAssignment?: {
      assignedToOrganization: boolean;
      assignmentStatus: ProfileAssignmentStatus;
      organizationSlug: string | null;
    },
  ) {
    const payload: JwtPayload = {
      sub: user.id,
      organizationId: user.organizationId,
      email: user.email,
      role: user.role,
      sessionVersion: user.sessionVersion,
    };

    const accessToken = await this.jwt.signAsync(payload, {
      secret: this.config.getOrThrow<string>("JWT_ACCESS_SECRET"),
      expiresIn: this.config.get<TokenLifetime>("JWT_ACCESS_TTL", "15m"),
    });
    const refreshToken = await this.jwt.signAsync(payload, {
      secret: this.config.getOrThrow<string>("JWT_REFRESH_SECRET"),
      expiresIn: this.config.get<TokenLifetime>("JWT_REFRESH_TTL", "30d"),
      // Two sessions opened in the same second must not share a token.
      jwtid: randomUUID(),
    });

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: this.refreshTokenDigest(refreshToken),
        expiresAt: this.refreshExpiryDate(),
      },
    });

    return {
      requiresOnboarding: false as const,
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        organizationId: user.organizationId,
        username: user.username,
        email: user.email,
        role: user.role,
        firstName: user.firstName,
        lastName: user.lastName,
      },
      profileAssignment,
    };
  }

  private async registrationResponse(
    user: User,
    profileAssignment?: {
      assignedToOrganization: boolean;
      assignmentStatus: ProfileAssignmentStatus;
      organizationSlug: string | null;
    },
  ) {
    const emailVerification = await this.sendVerificationEmail(user);
    if (!emailVerification.sent && !this.strictEmailVerification()) {
      this.logger.warn(
        `Auto-verifying user ${user.id} at registration: the verification email could not be sent and EMAIL_VERIFICATION_REQUIRED is not enabled.`,
      );
      await this.prisma.user.update({
        where: { id: user.id },
        data: { emailVerifiedAt: new Date() },
      });
    }

    return {
      success: true,
      requiresEmailVerification:
        emailVerification.sent || this.strictEmailVerification(),
      emailVerificationSent: emailVerification.sent,
      email: user.email,
      profileAssignment,
    };
  }

  private async sendVerificationEmail(user: User) {
    if (!user.email) {
      throw new BadRequestException("User has no email address.");
    }
    const selector = randomBytes(16).toString("hex");
    const secret = randomBytes(32).toString("hex");
    const token = `${selector}.${secret}`;
    await this.prisma.emailVerificationToken.create({
      data: {
        userId: user.id,
        selector,
        tokenHash: await this.hashSecret(secret),
        expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
      },
    });

    const verifyUrl = this.frontendLink(`/verify-email?token=${token}`);
    const sendResult = await this.mail.send({
      to: user.email,
      idempotencyKey: `verify-email:${selector}`,
      ...verifyEmailTemplate(this.displayName(user), verifyUrl),
    });

    if (!sendResult.sent) {
      await this.prisma.emailVerificationToken.deleteMany({
        where: { selector },
      });
    }

    return sendResult;
  }

  private assertEmailVerificationReady() {
    if (this.strictEmailVerification() && !this.mail.isConfigured()) {
      throw new ServiceUnavailableException(
        "Email verification is not configured.",
      );
    }
  }

  private strictEmailVerification() {
    return isEmailVerificationRequired(this.config);
  }

  private verificationCooldownDate() {
    const minutes = Number(
      this.config.get("EMAIL_VERIFICATION_COOLDOWN_MINUTES") ??
        this.config.get("EMAIL_VERIFICATION_RESEND_COOLDOWN_MINUTES") ??
        5,
    );
    return new Date(Date.now() - 1000 * 60 * minutes);
  }

  private async verifyRefreshToken(token: string): Promise<JwtPayload> {
    try {
      return await this.jwt.verifyAsync<JwtPayload>(token, {
        secret: this.config.getOrThrow<string>("JWT_REFRESH_SECRET"),
      });
    } catch {
      throw new ForbiddenException("Refresh token is invalid or expired.");
    }
  }

  /**
   * bcrypt only reads the first 72 bytes, which are identical in every JWT of
   * the same user. The token is signed and high-entropy, so SHA-256 is enough.
   */
  private refreshTokenDigest(token: string) {
    return createHash("sha256").update(token).digest("hex");
  }

  private hashSecret(value: string) {
    const rounds = Number(this.config.get("BCRYPT_SALT_ROUNDS") ?? 12);
    return bcrypt.hash(value, rounds);
  }

  private refreshExpiryDate() {
    const days = Number(this.config.get("JWT_REFRESH_DAYS") ?? 30);
    return new Date(Date.now() + 1000 * 60 * 60 * 24 * days);
  }

  private async uniqueOrganizationSlug(value: string) {
    const base = value
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "");
    const slug = base || "organization";
    const existing = await this.prisma.organization.findUnique({
      where: { slug },
    });
    return existing ? `${slug}-${Date.now()}` : slug;
  }
}
