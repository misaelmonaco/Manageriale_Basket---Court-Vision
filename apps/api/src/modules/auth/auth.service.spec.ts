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

  it.each([Role.PARENT, Role.SUPER_ADMIN])(
    "rejects public registration for role %s",
    async (role) => {
      const prisma = { user: { findFirst: jest.fn() } };
      const { service } = buildService(prisma);

      await expect(service.register(registerDto(role))).rejects.toThrow(ForbiddenException);
      expect(prisma.user.findFirst).not.toHaveBeenCalled();
    },
  );

  it("allows public registration for PLAYER and COACH as UNASSIGNED when no slug is passed", async () => {
    const playerCreate = jest.fn().mockResolvedValue({});
    const coachCreate = jest.fn().mockResolvedValue({});
    const userCreate = jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
      id: `u-${String(data.role).toLowerCase()}`,
      ...data,
    }));
    const prisma = {
      user: { findFirst: jest.fn().mockResolvedValue(null) },
      organization: { findUnique: jest.fn().mockResolvedValue(null) },
      emailVerificationToken: { create: jest.fn().mockResolvedValue({}) },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          user: { create: userCreate },
          player: { create: playerCreate },
          coach: { create: coachCreate },
        }),
      ),
    };
    const { service, mailSend } = buildService(prisma);

    const playerRes = await service.register({
      ...registerDto(Role.PLAYER),
      jerseyNumber: 12,
    });
    expect(playerRes.success).toBe(true);
    expect(playerRes.profileAssignment?.assignmentStatus).toBe("UNASSIGNED");
    expect(playerCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          jerseyNumber: 12,
          assignmentStatus: "UNASSIGNED",
        }),
      }),
    );

    const coachRes = await service.register({
      ...registerDto(Role.COACH),
      username: "luca.coach",
      email: "luca@coach.it",
      licenseNumber: "FIP-999",
    });
    expect(coachRes.success).toBe(true);
    expect(coachRes.profileAssignment?.assignmentStatus).toBe("UNASSIGNED");
    expect(coachCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          licenseNumber: "FIP-999",
          assignmentStatus: "UNASSIGNED",
        }),
      }),
    );
    expect(userCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ mustCompleteOnboarding: false }),
      }),
    );
    expect(mailSend).toHaveBeenCalledTimes(2);
  });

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

  it("rejects a DIRECTOR registering with the slug of an existing organization", async () => {
    const userCreate = jest.fn();
    const prisma = {
      user: { findFirst: jest.fn().mockResolvedValue(null), create: userCreate },
      organization: { findUnique: jest.fn().mockResolvedValue({ id: "org-victim", slug: "club-test" }) },
      $transaction: jest.fn(),
    };
    const { service, mailSend } = buildService(prisma);

    await expect(
      service.register({ ...registerDto(Role.DIRECTOR), organizationSlug: "club-test" }),
    ).rejects.toThrow(ConflictException);
    expect(userCreate).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(mailSend).not.toHaveBeenCalled();
  });

  it.each([Role.PLAYER, Role.COACH])("never attaches a %s to an organization through its slug", async (role) => {
    const create = jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: "u-1", ...data }));
    const prisma = {
      user: { findFirst: jest.fn().mockResolvedValue(null) },
      organization: { findUnique: jest.fn().mockResolvedValue({ id: "org-victim", slug: "club-test" }) },
      emailVerificationToken: { create: jest.fn().mockResolvedValue({}) },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({ user: { create }, player: { create }, coach: { create } }),
      ),
    };
    const { service } = buildService(prisma);

    const result = await service.register({ ...registerDto(role), organizationSlug: "club-test" });

    expect(create).toHaveBeenCalledTimes(2);
    for (const [args] of create.mock.calls) expect(args.data.organizationId).toBeUndefined();
    expect(result.profileAssignment).toEqual({
      assignedToOrganization: false,
      assignmentStatus: "UNASSIGNED",
      organizationSlug: null,
    });
  });

  describe("refresh token rotation", () => {
    type Row = { id: string; userId: string; tokenHash: string; revokedAt: Date | null; expiresAt: Date };

    async function signedIn() {
      const account = {
        id: "11111111-1111-4111-8111-111111111111",
        organizationId: "org-1",
        email: "mario@club.it",
        username: "mario.rossi",
        emailVerifiedAt: new Date(),
        mustCompleteOnboarding: false,
        passwordHash: await bcrypt.hash("Password123!", 4),
        firstName: "Mario",
        lastName: "Rossi",
        role: Role.PLAYER,
        isActive: true,
      };
      const rows: Row[] = [];
      const prisma = {
        user: {
          findFirst: jest.fn().mockResolvedValue(account),
          findUnique: jest.fn().mockResolvedValue(account),
        },
        refreshToken: {
          create: jest.fn(async ({ data }: { data: Omit<Row, "id" | "revokedAt"> }) => {
            rows.push({ id: String(rows.length), revokedAt: null, ...data });
          }),
          findFirst: jest.fn(
            async ({ where }: { where: { userId: string; tokenHash: string } }) =>
              rows.find((r) => r.userId === where.userId && r.tokenHash === where.tokenHash && !r.revokedAt) ?? null,
          ),
          updateMany: jest.fn(async ({ where }: { where: { id?: string } }) => {
            const hits = rows.filter((r) => r.id === where.id && !r.revokedAt);
            for (const row of hits) row.revokedAt = new Date();
            return { count: hits.length };
          }),
        },
      };
      const { service } = buildService(prisma);
      const login = async () => {
        const session = await service.login("mario.rossi", "Password123!");
        if (session.requiresOnboarding) throw new Error("Expected a session");
        return session;
      };
      return { service, login };
    }

    it("rejects a token that was already used", async () => {
      const { service, login } = await signedIn();
      const first = await login();
      const second = await service.refresh(first.refreshToken);

      expect(second.refreshToken).not.toBe(first.refreshToken);
      await expect(service.refresh(first.refreshToken)).rejects.toThrow(ForbiddenException);
      await expect(service.refresh(second.refreshToken)).resolves.toHaveProperty("accessToken");
    });

    it("lets only one of two simultaneous requests consume a token", async () => {
      const { service, login } = await signedIn();
      const { refreshToken } = await login();

      const results = await Promise.allSettled([service.refresh(refreshToken), service.refresh(refreshToken)]);

      expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    });

    it("keeps sessions on different devices independent", async () => {
      const { service, login } = await signedIn();
      const phone = await login();
      const laptop = await login();

      await service.refresh(laptop.refreshToken);
      await expect(service.refresh(phone.refreshToken)).resolves.toHaveProperty("accessToken");
    });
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

  it("rejects onboarding tokens and closed sessions in JwtStrategy.validate", async () => {
    const account = { organizationId: "org-1", email: "a@b.it", role: Role.PLAYER, isActive: true, sessionVersion: 2 };
    const findUnique = jest.fn().mockResolvedValue(account);
    const strategy = new JwtStrategy(makeConfig(), { user: { findUnique } } as unknown as PrismaService);
    await expect(
      strategy.validate({ sub: "u-1", organizationId: null, email: null, role: Role.PLAYER, purpose: "onboarding" }),
    ).rejects.toThrow(UnauthorizedException);

    const valid = { sub: "u-1", organizationId: "org-1", email: "a@b.it", role: Role.PLAYER };
    expect(await strategy.validate({ ...valid, sessionVersion: 2 })).toEqual(valid);

    for (const closed of [{ ...valid, sessionVersion: 1 }, valid]) {
      await expect(strategy.validate(closed)).rejects.toThrow(UnauthorizedException);
    }
    for (const gone of [null, { ...account, isActive: false }]) {
      findUnique.mockResolvedValueOnce(gone);
      await expect(strategy.validate({ ...valid, sessionVersion: 2 })).rejects.toThrow(UnauthorizedException);
    }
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
