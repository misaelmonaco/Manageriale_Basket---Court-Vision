import { BadRequestException, ConflictException, ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { Role } from "@prisma/client";
import * as bcrypt from "bcrypt";
import { PrismaService } from "../../prisma/prisma.service";
import { TenantService } from "../../shared/tenant/tenant.service";
import { MailService } from "../mail/mail.service";
import { AuthService } from "./auth.service";
import { RegisterDto } from "./dto/register.dto";
import { JwtStrategy } from "./strategies/jwt.strategy";

function makeConfig(overrides: Record<string, string | number> = {}) {
  const values: Record<string, string | number> = {
    JWT_ACCESS_SECRET: "test-access-secret-1234567890",
    JWT_REFRESH_SECRET: "test-refresh-secret-1234567890",
    BCRYPT_SALT_ROUNDS: 4,
    EMAIL_VERIFICATION_REQUIRED: "true",
    FRONTEND_URL: "http://localhost:3000",
    ...overrides,
  };
  return {
    get: jest.fn((key: string, fallback?: unknown) => (key in values ? values[key] : fallback)),
    getOrThrow: jest.fn((key: string) => {
      if (!(key in values)) throw new Error(`Missing config ${key}`);
      return values[key];
    }),
  } as unknown as ConfigService;
}

describe("AuthService director-managed onboarding", () => {
  const jwt = new JwtService({});

  function buildService(prismaMock: Record<string, unknown>, mailSend = jest.fn().mockResolvedValue({ sent: true })) {
    const config = makeConfig();
    const mail = {
      send: mailSend,
      isConfigured: jest.fn().mockReturnValue(true),
    } as unknown as MailService;
    const tenant = {} as TenantService;
    const service = new AuthService(prismaMock as unknown as PrismaService, jwt, config, tenant, mail);
    return { service, config, mail, mailSend };
  }

  function registerDto(role: Role): RegisterDto {
    return {
      username: "mario.rossi",
      email: "mario@club.it",
      password: "Password123!",
      firstName: "Mario",
      lastName: "Rossi",
      birthDate: "1990-01-01",
      role,
      organizationName: "Club Test",
    };
  }

  it.each([Role.PLAYER, Role.COACH, Role.PARENT, Role.SUPER_ADMIN])(
    "rejects public registration for role %s",
    async (role) => {
      const prisma = { user: { findFirst: jest.fn() } };
      const { service } = buildService(prisma);

      await expect(service.register(registerDto(role))).rejects.toThrow(ForbiddenException);
      expect(prisma.user.findFirst).not.toHaveBeenCalled();
    },
  );

  it("allows public registration for DIRECTOR and normalizes email and username", async () => {
    const createdUser = {
      id: "u-dir-1",
      organizationId: "org-1",
      email: "mario@club.it",
      username: "mario.rossi",
      firstName: "Mario",
      lastName: "Rossi",
      role: Role.DIRECTOR,
    };
    const prisma = {
      user: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
      organization: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
      emailVerificationToken: {
        create: jest.fn().mockResolvedValue({}),
      },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          organization: { create: jest.fn().mockResolvedValue({ id: "org-1", slug: "club-test" }) },
          user: { create: jest.fn().mockResolvedValue(createdUser) },
        }),
      ),
    };
    const { service, mailSend } = buildService(prisma);

    const result = await service.register({
      ...registerDto(Role.DIRECTOR),
      email: "  Mario@Club.it  ",
      username: "  Mario.Rossi ",
    });

    expect(result.success).toBe(true);
    expect(result.email).toBe("mario@club.it");
    expect(mailSend).toHaveBeenCalledTimes(1);
  });

  it("returns an onboarding challenge when logging in by username before completing onboarding", async () => {
    const tempHash = await bcrypt.hash("TempPass123!", 4);
    const pendingUser = {
      id: "u-player-pending",
      organizationId: "org-1",
      username: "nuovo.atleta",
      email: null,
      emailVerifiedAt: null,
      mustCompleteOnboarding: true,
      passwordHash: tempHash,
      firstName: "Luca",
      lastName: "Bianchi",
      role: Role.PLAYER,
      isActive: true,
    };
    const prisma = {
      user: { findFirst: jest.fn().mockResolvedValue(pendingUser) },
      refreshToken: { create: jest.fn(), updateMany: jest.fn() },
    };
    const { service, mailSend } = buildService(prisma);

    const res = await service.login("  NUOVO.ATLETA ", "TempPass123!");

    expect(res.requiresOnboarding).toBe(true);
    if (!res.requiresOnboarding) throw new Error("Expected onboarding challenge");
    expect(typeof res.onboardingToken).toBe("string");
    expect(res.user.username).toBe("nuovo.atleta");
    expect(res.user.email).toBeNull();
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    expect(mailSend).not.toHaveBeenCalled();
  });

  it("rejects onboarding tokens in JwtStrategy.validate", () => {
    const strategy = new JwtStrategy(makeConfig());
    expect(() =>
      strategy.validate({ sub: "u-1", organizationId: null, email: null, role: Role.PLAYER, purpose: "onboarding" }),
    ).toThrow(UnauthorizedException);

    const valid = { sub: "u-1", organizationId: "org-1", email: "a@b.it", role: Role.PLAYER };
    expect(strategy.validate(valid)).toEqual(valid);
  });

  it("validates onboarding token, temporary password reuse, conflicts, and updates user on completeOnboarding", async () => {
    const tempHash = await bcrypt.hash("TempPass123!", 4);
    const pendingUser = {
      id: "u-player-pending",
      organizationId: "org-1",
      username: "nuovo.atleta",
      email: null,
      emailVerifiedAt: null,
      mustCompleteOnboarding: true,
      passwordHash: tempHash,
      firstName: "Luca",
      lastName: "Bianchi",
      role: Role.PLAYER,
      isActive: true,
    };
    const updatedUser = {
      ...pendingUser,
      username: "luca.bianchi",
      email: "luca@example.com",
      mustCompleteOnboarding: false,
    };
    const updateMock = jest.fn().mockResolvedValue(updatedUser);
    const revokeMock = jest.fn().mockResolvedValue({});
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue(pendingUser),
        findFirst: jest.fn().mockResolvedValue(null),
        update: jest.fn().mockResolvedValue(updatedUser),
      },
      emailVerificationToken: {
        create: jest.fn().mockResolvedValue({}),
      },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          user: { update: updateMock },
          refreshToken: { updateMany: revokeMock },
        }),
      ),
    };
    const { service, mailSend } = buildService(prisma);

    // Invalid token
    await expect(
      service.completeOnboarding({
        onboardingToken: "not-a-jwt",
        username: "luca.bianchi",
        email: "luca@example.com",
        password: "NewPassword123!",
      }),
    ).rejects.toThrow(UnauthorizedException);

    // Non-onboarding JWT
    const wrongPurposeToken = await jwt.signAsync(
      { sub: pendingUser.id, role: Role.PLAYER },
      { secret: "test-access-secret-1234567890" },
    );
    await expect(
      service.completeOnboarding({
        onboardingToken: wrongPurposeToken,
        username: "luca.bianchi",
        email: "luca@example.com",
        password: "NewPassword123!",
      }),
    ).rejects.toThrow(UnauthorizedException);

    const validToken = await jwt.signAsync(
      { sub: pendingUser.id, purpose: "onboarding" },
      { secret: "test-access-secret-1234567890" },
    );

    // Reusing temporary password
    await expect(
      service.completeOnboarding({
        onboardingToken: validToken,
        username: "luca.bianchi",
        email: "luca@example.com",
        password: "TempPass123!",
      }),
    ).rejects.toThrow(BadRequestException);

    // Duplicate email
    (prisma.user.findFirst as jest.Mock).mockResolvedValueOnce({
      id: "other-user",
      email: "luca@example.com",
      username: "other",
    });
    await expect(
      service.completeOnboarding({
        onboardingToken: validToken,
        username: "luca.bianchi",
        email: "luca@example.com",
        password: "NewPassword123!",
      }),
    ).rejects.toThrow(ConflictException);

    // Duplicate username
    (prisma.user.findFirst as jest.Mock).mockResolvedValueOnce({
      id: "other-user",
      email: "other@example.com",
      username: "luca.bianchi",
    });
    await expect(
      service.completeOnboarding({
        onboardingToken: validToken,
        username: "luca.bianchi",
        email: "luca@example.com",
        password: "NewPassword123!",
      }),
    ).rejects.toThrow(ConflictException);

    // Happy path
    const result = await service.completeOnboarding({
      onboardingToken: validToken,
      username: "  Luca.Bianchi  ",
      email: "  Luca@Example.com  ",
      password: "NewPassword123!",
    });

    expect(result).toEqual({
      success: true,
      requiresEmailVerification: true,
      emailVerificationSent: true,
      email: "luca@example.com",
      username: "luca.bianchi",
    });
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: pendingUser.id },
        data: expect.objectContaining({
          username: "luca.bianchi",
          email: "luca@example.com",
          emailVerifiedAt: null,
          mustCompleteOnboarding: false,
        }),
      }),
    );
    expect(revokeMock).toHaveBeenCalledTimes(1);
    expect(mailSend).toHaveBeenCalledTimes(1);
  });
});
