import { ForbiddenException } from "@nestjs/common";
import { Role } from "@prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { RequestUser } from "../../shared/auth/request-user.type";
import { PageQueryDto } from "../../shared/pagination/page-query.dto";
import { TenantService } from "../../shared/tenant/tenant.service";
import { MatchesService } from "./matches.service";

const ORG = "11111111-1111-4111-8111-111111111111";

function userWith(role: Role, sub: string): RequestUser {
  return { sub, organizationId: ORG, email: "user@example.com", role };
}

function query() {
  return Object.assign(new PageQueryDto(), { page: 1, pageSize: 25 });
}

function setup() {
  const findMany = jest.fn().mockReturnValue([]);
  const count = jest.fn().mockResolvedValue(1);
  const findUniqueOrThrow = jest.fn().mockResolvedValue({ id: "m-1" });

  const prisma = {
    match: { findMany, count, findUniqueOrThrow },
    $transaction: (ops: unknown[]) => Promise.resolve(ops),
  } as unknown as PrismaService;

  const tenant = { resolveForUserOrSlug: jest.fn().mockResolvedValue(ORG) } as unknown as TenantService;

  return {
    service: new MatchesService(prisma, tenant),
    findMany,
    count,
  };
}

describe("MatchesService PARENT & PLAYER visibility", () => {
  it("scopes findAll for PLAYER and PARENT and leaves DIRECTOR unscoped", async () => {
    const { service, findMany } = setup();
    const q = query();

    await service.findAll(userWith(Role.PLAYER, "player-1"), q);
    expect(findMany.mock.calls[0][0].where).toEqual({
      organizationId: ORG,
      homeTeam: { players: { some: { userId: "player-1" } } },
    });

    await service.findAll(userWith(Role.PARENT, "parent-1"), q);
    expect(findMany.mock.calls[1][0].where).toEqual({
      organizationId: ORG,
      homeTeam: { players: { some: { parents: { some: { parentId: "parent-1" } } } } },
    });

    await service.findAll(userWith(Role.DIRECTOR, "dir-1"), q);
    expect(findMany.mock.calls[2][0].where).toEqual({ organizationId: ORG });
  });

  it("allows visible matches on findOne and rejects unauthorized ones", async () => {
    const { service, count } = setup();

    count.mockResolvedValueOnce(1);
    await expect(service.findOne(userWith(Role.PARENT, "parent-1"), "m-1")).resolves.toEqual({ id: "m-1" });

    count.mockResolvedValueOnce(0);
    await expect(service.findOne(userWith(Role.PLAYER, "player-1"), "m-1")).rejects.toThrow(ForbiddenException);
  });
});
