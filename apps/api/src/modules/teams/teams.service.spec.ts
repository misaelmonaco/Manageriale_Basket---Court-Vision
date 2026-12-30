import { ForbiddenException } from "@nestjs/common";
import { Role } from "@prisma/client";
import { RequestUser } from "../../shared/auth/request-user.type";
import { PageQueryDto } from "../../shared/pagination/page-query.dto";
import { TenantService } from "../../shared/tenant/tenant.service";
import { TeamsRepository } from "./teams.repository";
import { TeamsService } from "./teams.service";

const ORG = "11111111-1111-4111-8111-111111111111";
const CHILD_TEAM = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OTHER_TEAM = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function userWith(role: Role, sub = "user-1"): RequestUser {
  return { sub, organizationId: ORG, email: "user@example.com", role };
}

function query() {
  return Object.assign(new PageQueryDto(), { page: 1, pageSize: 25 });
}

function setup() {
  const findParentTeamIds = jest.fn().mockResolvedValue([CHILD_TEAM]);
  const findPlayerTeamIds = jest.fn().mockResolvedValue([CHILD_TEAM]);
  const findMany = jest.fn().mockResolvedValue([{ id: CHILD_TEAM }]);
  const count = jest.fn().mockResolvedValue(1);
  const teamPlayer = (id: string, userId: string, parentId: string) => ({
    id,
    userId,
    jerseyNumber: 7,
    birthDate: new Date("2010-01-01"),
    medicalExpiresAt: new Date("2027-01-01"),
    user: { id: userId, firstName: "Nome", lastName: "Cognome", email: `${userId}@example.com`, birthDate: null },
    payments: [{ id: `payment-${id}` }],
    parents: [{ parentId }].filter((link) => link.parentId === "parent-1"),
  });
  const findOne = jest.fn().mockResolvedValue({
    id: CHILD_TEAM,
    players: [teamPlayer("own", "player-user-1", "parent-1"), teamPlayer("mate", "player-user-2", "parent-2")],
  });

  const repository = {
    findParentTeamIds,
    findPlayerTeamIds,
    findMany,
    count,
    findOne,
  } as unknown as TeamsRepository;

  const tenant = {
    resolveForUserOrSlug: jest.fn().mockResolvedValue(ORG),
  } as unknown as TenantService;

  return {
    service: new TeamsService(repository, tenant),
    findParentTeamIds,
    findPlayerTeamIds,
    findMany,
    count,
    findOne,
  };
}

describe("TeamsService PARENT & PLAYER visibility", () => {
  it("scopes findAll for a PARENT to the linked child's teams", async () => {
    const { service, findParentTeamIds, findMany, count } = setup();
    const pageQuery = query();

    await service.findAll(userWith(Role.PARENT, "parent-1"), pageQuery);

    expect(findParentTeamIds).toHaveBeenCalledWith("parent-1", ORG);
    expect(findMany).toHaveBeenCalledWith(ORG, pageQuery, [CHILD_TEAM]);
    expect(count).toHaveBeenCalledWith(ORG, [CHILD_TEAM]);
  });

  it("scopes findAll for a PLAYER to their own team", async () => {
    const { service, findPlayerTeamIds, findMany, count } = setup();
    const pageQuery = query();

    await service.findAll(userWith(Role.PLAYER, "player-user-1"), pageQuery);

    expect(findPlayerTeamIds).toHaveBeenCalledWith("player-user-1", ORG);
    expect(findMany).toHaveBeenCalledWith(ORG, pageQuery, [CHILD_TEAM]);
    expect(count).toHaveBeenCalledWith(ORG, [CHILD_TEAM]);
  });

  it("returns no teams when a PARENT has no linked assigned child", async () => {
    const { service, findParentTeamIds, findMany, count } = setup();
    findParentTeamIds.mockResolvedValue([]);
    const pageQuery = query();

    await service.findAll(userWith(Role.PARENT, "parent-1"), pageQuery);

    expect(findMany).toHaveBeenCalledWith(ORG, pageQuery, []);
    expect(count).toHaveBeenCalledWith(ORG, []);
  });

  it("allows a PARENT to view their child's team with payment privacy scoping", async () => {
    const { service, findOne } = setup();

    await service.findOne(userWith(Role.PARENT, "parent-1"), CHILD_TEAM);

    expect(findOne).toHaveBeenCalledWith(CHILD_TEAM, ORG, { parentUserId: "parent-1" });
  });

  it("allows a PLAYER to view their own team with payment privacy scoping", async () => {
    const { service, findOne } = setup();

    await service.findOne(userWith(Role.PLAYER, "player-user-1"), CHILD_TEAM);

    expect(findOne).toHaveBeenCalledWith(CHILD_TEAM, ORG, { playerUserId: "player-user-1" });
  });

  it.each([
    [Role.PARENT, "parent-1"],
    [Role.PLAYER, "player-user-1"],
  ])("hides teammates' personal data from a %s", async (role, sub) => {
    const { service } = setup();
    const [own, mate] = (await service.findOne(userWith(role, sub), CHILD_TEAM)).players;

    expect(own?.user?.email).toBe("player-user-1@example.com");
    expect(own?.birthDate).toBeInstanceOf(Date);
    expect(mate).toMatchObject({ birthDate: null, medicalExpiresAt: null, payments: [], user: { firstName: "Nome", email: null } });
  });

  it("hides payments from a COACH but not from a DIRECTOR", async () => {
    const { service } = setup();
    const coachView = await service.findOne(userWith(Role.COACH), CHILD_TEAM);
    const directorView = await service.findOne(userWith(Role.DIRECTOR), CHILD_TEAM);

    expect(coachView.players.every((player) => player.payments === undefined)).toBe(true);
    expect(directorView.players[0]?.payments).toHaveLength(1);
  });

  it("rejects a PARENT or PLAYER trying to view another team", async () => {
    const { service, findOne } = setup();

    await expect(service.findOne(userWith(Role.PARENT, "parent-1"), OTHER_TEAM)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(service.findOne(userWith(Role.PLAYER, "player-user-1"), OTHER_TEAM)).rejects.toThrow(
      ForbiddenException,
    );
    expect(findOne).not.toHaveBeenCalled();
  });

  it("does not restrict a DIRECTOR on findAll or findOne", async () => {
    const { service, findParentTeamIds, findPlayerTeamIds, findMany, count, findOne } = setup();
    const pageQuery = query();

    await service.findAll(userWith(Role.DIRECTOR), pageQuery);
    await service.findOne(userWith(Role.DIRECTOR), OTHER_TEAM);

    expect(findParentTeamIds).not.toHaveBeenCalled();
    expect(findPlayerTeamIds).not.toHaveBeenCalled();
    expect(findMany).toHaveBeenCalledWith(ORG, pageQuery, undefined);
    expect(count).toHaveBeenCalledWith(ORG, undefined);
    expect(findOne).toHaveBeenCalledWith(OTHER_TEAM, ORG);
  });
});
