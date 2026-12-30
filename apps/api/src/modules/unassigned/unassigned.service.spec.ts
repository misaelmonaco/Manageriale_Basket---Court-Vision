import { ConfigService } from "@nestjs/config";
import { Role } from "@prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { RequestUser } from "../../shared/auth/request-user.type";
import { safeUserSelect } from "../../shared/prisma/safe-user.select";
import { MailService } from "../mail/mail.service";
import { AssignableProfileType } from "./dto/profile-type.dto";
import { UnassignedRepository } from "./unassigned.repository";
import { UnassignedService } from "./unassigned.service";

const director: RequestUser = { sub: "dir-1", organizationId: "org-1", email: "dir@club.it", role: Role.DIRECTOR };

/** Every query that produces a response goes through `respond`. */
function setup() {
  const respond = jest.fn().mockResolvedValue({});
  const free = { userId: "u-1", organizationId: null, teamId: null, assignmentStatus: "UNASSIGNED", teams: [] };
  const prisma = {
    team: { findUnique: jest.fn().mockResolvedValue({ id: "team-1", organizationId: "org-1" }) },
    player: { findUnique: jest.fn().mockResolvedValue(free), update: respond },
    coach: { findUnique: jest.fn().mockResolvedValue(free), update: respond, findUniqueOrThrow: respond },
    user: {
      findUnique: jest.fn().mockResolvedValue({ role: Role.DIRECTOR, organizationId: "org-1", directorTeams: [] }),
      update: respond,
      findUniqueOrThrow: respond,
    },
    coachTeam: { deleteMany: jest.fn(), upsert: jest.fn() },
    directorTeam: { upsert: jest.fn() },
    $transaction: (cb: (tx: unknown) => Promise<unknown>) => cb(prisma),
  };
  const service = new UnassignedService(
    prisma as unknown as PrismaService,
    {} as UnassignedRepository,
    { send: jest.fn() } as unknown as MailService,
    { get: jest.fn((_key: string, fallback: string) => fallback) } as unknown as ConfigService,
  );
  return { service, respond };
}

describe("UnassignedService responses", () => {
  describe.each(Object.values(AssignableProfileType))("%s", (profileType) => {
    it.each(["organization", "team"])("never returns the password hash after a %s assignment", async (target) => {
      const { service, respond } = setup();
      if (target === "team") await service.assignTeam(director, "p-1", { profileType, teamId: "team-1" });
      else await service.assignOrganization(director, "p-1", { profileType });

      // The last query is the one whose result is sent to the client.
      const query = respond.mock.calls.at(-1)?.[0];
      if (profileType === AssignableProfileType.DIRECTOR) {
        expect(query.select).toEqual(expect.objectContaining(safeUserSelect));
        expect(query.select).not.toHaveProperty("passwordHash");
      } else {
        expect(query.include.user).toEqual({ select: safeUserSelect });
      }
    });
  });
});
