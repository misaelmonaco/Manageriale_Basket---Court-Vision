import { ConflictException, ForbiddenException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Role } from "@prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { RequestUser } from "../../shared/auth/request-user.type";
import { PageQueryDto } from "../../shared/pagination/page-query.dto";
import { DocumentStorageService } from "../../shared/storage/document-storage.service";
import { TenantService } from "../../shared/tenant/tenant.service";
import { PlayersRepository } from "./players.repository";
import { PlayersService } from "./players.service";

const ORG = "11111111-1111-4111-8111-111111111111";

function userWith(role: Role, sub: string): RequestUser {
  return { sub, organizationId: ORG, email: "user@example.com", role };
}

function query() {
  return Object.assign(new PageQueryDto(), { page: 1, pageSize: 25 });
}

function setup(playerRecord: { id: string; userId: string | null; parents: { parentId: string }[] }) {
  const findMany = jest.fn().mockResolvedValue([playerRecord]);
  const count = jest.fn().mockResolvedValue(1);
  const findOne = jest.fn().mockResolvedValue(playerRecord);

  const repository = { findMany, count, findOne } as unknown as PlayersRepository;
  const tenant = { resolveForUserOrSlug: jest.fn().mockResolvedValue(ORG) } as unknown as TenantService;
  const prisma = {} as PrismaService;
  const config = {} as ConfigService;

  return {
    service: new PlayersService(repository, tenant, prisma, config, {} as DocumentStorageService),
    findMany,
    count,
    findOne,
  };
}

describe("PlayersService PARENT & PLAYER visibility", () => {
  const ownPlayer = { id: "p-1", userId: "player-user-1", parents: [{ parentId: "parent-1" }] };

  it("scopes findAll for PLAYER and PARENT and leaves DIRECTOR unscoped", async () => {
    const { service, findMany, count } = setup(ownPlayer);
    const q = query();

    await service.findAll(userWith(Role.PLAYER, "player-user-1"), q);
    expect(findMany).toHaveBeenLastCalledWith(ORG, q, { userId: "player-user-1" });
    expect(count).toHaveBeenLastCalledWith(ORG, { userId: "player-user-1" });

    await service.findAll(userWith(Role.PARENT, "parent-1"), q);
    expect(findMany).toHaveBeenLastCalledWith(ORG, q, { parents: { some: { parentId: "parent-1" } } });
    expect(count).toHaveBeenLastCalledWith(ORG, { parents: { some: { parentId: "parent-1" } } });

    await service.findAll(userWith(Role.DIRECTOR, "dir-1"), q);
    expect(findMany).toHaveBeenLastCalledWith(ORG, q, undefined);
    expect(count).toHaveBeenLastCalledWith(ORG, undefined);
  });

  it("allows PLAYER and linked PARENT on findOne and rejects others", async () => {
    const { service } = setup(ownPlayer);

    await expect(service.findOne(userWith(Role.PLAYER, "player-user-1"), "p-1")).resolves.toEqual(ownPlayer);
    await expect(service.findOne(userWith(Role.PARENT, "parent-1"), "p-1")).resolves.toEqual(ownPlayer);
    await expect(service.findOne(userWith(Role.DIRECTOR, "dir-1"), "p-1")).resolves.toEqual(ownPlayer);

    await expect(service.findOne(userWith(Role.PLAYER, "other-player"), "p-1")).rejects.toThrow(ForbiddenException);
    await expect(service.findOne(userWith(Role.PARENT, "other-parent"), "p-1")).rejects.toThrow(ForbiddenException);
  });

  it("provisions a linked PLAYER user without email and requiring onboarding, and rejects duplicate username", async () => {
    const userCreate = jest.fn().mockResolvedValue({ id: "u-new-1" });
    const playerCreate = jest.fn().mockResolvedValue({ id: "p-new-1", userId: "u-new-1" });
    const prisma = {
      user: {
        findFirst: jest.fn().mockResolvedValueOnce({ id: "existing" }).mockResolvedValueOnce(null),
      },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          user: { create: userCreate },
          player: { create: playerCreate },
        }),
      ),
    } as unknown as PrismaService;
    const repository = { countTenantTeams: jest.fn().mockResolvedValue(1) } as unknown as PlayersRepository;
    const tenant = { resolveForUserOrSlug: jest.fn().mockResolvedValue(ORG) } as unknown as TenantService;
    const config = { get: jest.fn().mockReturnValue(4) } as unknown as ConfigService;
    const service = new PlayersService(repository, tenant, prisma, config, {} as DocumentStorageService);

    const dto = {
      username: "  Mario.Rossi ",
      password: "TempPassword123!",
      firstName: "Mario",
      lastName: "Rossi",
      birthDate: new Date("2008-05-10"),
      jerseyNumber: 7,
    };

    await expect(service.create(userWith(Role.DIRECTOR, "dir-1"), dto)).rejects.toThrow(ConflictException);

    await service.create(userWith(Role.DIRECTOR, "dir-1"), dto);
    expect(userCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: ORG,
          username: "mario.rossi",
          email: null,
          emailVerifiedAt: null,
          mustCompleteOnboarding: true,
          firstName: "Mario",
          lastName: "Rossi",
          role: Role.PLAYER,
        }),
      }),
    );
    expect(playerCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: ORG,
          userId: "u-new-1",
          jerseyNumber: 7,
        }),
      }),
    );
  });
});
