import { ForbiddenException, Injectable } from "@nestjs/common";
import { Prisma, Role } from "@prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { RequestUser } from "../../shared/auth/request-user.type";
import { DateRangeQueryDto, startsAtRange } from "../../shared/pagination/date-range-query.dto";
import { TenantService } from "../../shared/tenant/tenant.service";
import { CreateMatchDto } from "./dto/create-match.dto";
import { UpdateMatchDto } from "./dto/update-match.dto";

@Injectable()
export class MatchesService {
  constructor(private readonly prisma: PrismaService, private readonly tenant: TenantService) {}

  async findAll(user: RequestUser, query: DateRangeQueryDto) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    const where = { ...this.visibilityWhere(user, organizationId), ...startsAtRange(query) };
    const [data, total] = await this.prisma.$transaction([
      this.prisma.match.findMany({ where, include: { homeTeam: true }, orderBy: { startsAt: "asc" }, skip: (query.page - 1) * query.pageSize, take: query.pageSize }),
      this.prisma.match.count({ where }),
    ]);
    return { data, total, page: query.page, pageSize: query.pageSize };
  }

  async create(user: RequestUser, dto: CreateMatchDto) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    await this.assertTeamInTenant(organizationId, dto.homeTeamId);
    return this.prisma.match.create({ data: { ...dto, organizationId } });
  }

  async findOne(user: RequestUser, id: string) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    const match = await this.prisma.match.findUniqueOrThrow({ where: { id, organizationId }, include: { homeTeam: true } });

    if (user.role === Role.PLAYER || user.role === Role.PARENT) {
      const allowed = await this.prisma.match.count({
        where: { id, ...this.visibilityWhere(user, organizationId) },
      });
      if (allowed !== 1) {
        throw new ForbiddenException("You can only view matches for your team.");
      }
    }

    return match;
  }

  async update(user: RequestUser, id: string, dto: UpdateMatchDto) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    if (dto.homeTeamId) await this.assertTeamInTenant(organizationId, dto.homeTeamId);
    return this.prisma.match.update({ where: { id, organizationId }, data: dto, include: { homeTeam: true } });
  }

  async remove(user: RequestUser, id: string) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    return this.prisma.match.delete({ where: { id, organizationId } });
  }

  private visibilityWhere(user: RequestUser, organizationId: string): Prisma.MatchWhereInput {
    if (user.role === Role.PLAYER) {
      return { organizationId, homeTeam: { players: { some: { userId: user.sub } } } };
    }
    if (user.role === Role.PARENT) {
      return { organizationId, homeTeam: { players: { some: { parents: { some: { parentId: user.sub } } } } } };
    }
    return { organizationId };
  }

  private async assertTeamInTenant(organizationId: string, teamId: string) {
    const count = await this.prisma.team.count({ where: { id: teamId, organizationId } });
    if (count !== 1) throw new ForbiddenException("Team does not belong to this organization.");
  }
}
