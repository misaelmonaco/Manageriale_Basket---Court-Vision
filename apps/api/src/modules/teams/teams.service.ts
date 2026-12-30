import { ForbiddenException, Injectable } from "@nestjs/common";
import { Role } from "@prisma/client";
import { RequestUser } from "../../shared/auth/request-user.type";
import { PageQueryDto } from "../../shared/pagination/page-query.dto";
import { TenantService } from "../../shared/tenant/tenant.service";
import { CreateTeamDto } from "./dto/create-team.dto";
import { UpdateTeamDto } from "./dto/update-team.dto";
import { TeamsRepository } from "./teams.repository";

type TeamDetail = Awaited<ReturnType<TeamsRepository["findOne"]>>;
type TeamPlayer = TeamDetail["players"][number];

/** Families see who is in the team, not the teammates' personal data. */
function hideTeammateDetails(team: TeamDetail, isOwn: (player: TeamPlayer) => boolean) {
  return {
    ...team,
    players: team.players.map((player) =>
      isOwn(player)
        ? player
        : {
            id: player.id,
            jerseyNumber: player.jerseyNumber,
            birthDate: null,
            medicalExpiresAt: null,
            user: player.user && {
              id: player.user.id,
              firstName: player.user.firstName,
              lastName: player.user.lastName,
              email: null,
              birthDate: null,
            },
            payments: [],
          },
    ),
  };
}

@Injectable()
export class TeamsService {
  constructor(
    private readonly repository: TeamsRepository,
    private readonly tenant: TenantService,
  ) {}

  async findAll(user: RequestUser, query: PageQueryDto) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    const teamIds = await this.scopedTeamIds(user, organizationId);
    const [data, total] = await Promise.all([
      this.repository.findMany(organizationId, query, teamIds),
      this.repository.count(organizationId, teamIds),
    ]);
    return { data, total, page: query.page, pageSize: query.pageSize };
  }

  async findOne(user: RequestUser, id: string) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    if (user.role === Role.PARENT) {
      const teamIds = await this.repository.findParentTeamIds(user.sub, organizationId);
      if (!teamIds.includes(id)) {
        throw new ForbiddenException(
          "You can only view teams where your linked child participates.",
        );
      }
      const team = await this.repository.findOne(id, organizationId, { parentUserId: user.sub });
      return hideTeammateDetails(team, (player) => player.parents.some((link) => link.parentId === user.sub));
    }
    if (user.role === Role.PLAYER) {
      const teamIds = await this.repository.findPlayerTeamIds(user.sub, organizationId);
      if (!teamIds.includes(id)) {
        throw new ForbiddenException("You can only view your own team.");
      }
      const team = await this.repository.findOne(id, organizationId, { playerUserId: user.sub });
      return hideTeammateDetails(team, (player) => player.userId === user.sub);
    }
    const team = await this.repository.findOne(id, organizationId);
    // Coaches have no access to payments anywhere else in the API.
    if (user.role === Role.COACH) {
      return { ...team, players: team.players.map((player) => ({ ...player, payments: undefined })) };
    }
    return team;
  }

  async create(user: RequestUser, dto: CreateTeamDto) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user, dto.organizationSlug);
    const { organizationSlug, ...teamDto } = dto;
    void organizationSlug;
    return this.repository.create({ ...teamDto, organizationId });
  }

  async update(user: RequestUser, id: string, dto: UpdateTeamDto) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    return this.repository.update(id, organizationId, dto);
  }

  async remove(user: RequestUser, id: string) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    return this.repository.delete(id, organizationId);
  }

  private async scopedTeamIds(user: RequestUser, organizationId: string) {
    if (user.role === Role.PARENT) {
      return this.repository.findParentTeamIds(user.sub, organizationId);
    }
    if (user.role === Role.PLAYER) {
      return this.repository.findPlayerTeamIds(user.sub, organizationId);
    }
    return undefined;
  }
}
