import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { PageQueryDto } from "../../shared/pagination/page-query.dto";

export type TeamPaymentScope = {
  parentUserId?: string;
  playerUserId?: string;
};

@Injectable()
export class TeamsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findParentTeamIds(parentId: string, organizationId: string): Promise<string[]> {
    const rows = await this.prisma.playerParent.findMany({
      where: {
        parentId,
        player: { organizationId, teamId: { not: null } },
      },
      select: { player: { select: { teamId: true } } },
    });

    return Array.from(
      new Set(rows.map((row) => row.player.teamId).filter((id): id is string => Boolean(id))),
    );
  }

  async findPlayerTeamIds(userId: string, organizationId: string): Promise<string[]> {
    const rows = await this.prisma.player.findMany({
      where: { userId, organizationId, teamId: { not: null } },
      select: { teamId: true },
    });

    return Array.from(
      new Set(rows.map((row) => row.teamId).filter((id): id is string => Boolean(id))),
    );
  }

  findMany(organizationId: string, query: PageQueryDto, teamIds?: string[]) {
    return this.prisma.team.findMany({
      where: teamIds !== undefined ? { organizationId, id: { in: teamIds } } : { organizationId },
      include: { _count: { select: { players: true, coaches: true, directors: true } } },
      orderBy: { name: "asc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    });
  }

  count(organizationId: string, teamIds?: string[]) {
    return this.prisma.team.count({
      where: teamIds !== undefined ? { organizationId, id: { in: teamIds } } : { organizationId },
    });
  }

  findOne(id: string, organizationId: string, paymentScope?: TeamPaymentScope) {
    const paymentsInclude = paymentScope?.parentUserId
      ? {
          where: { player: { parents: { some: { parentId: paymentScope.parentUserId } } } },
          orderBy: { dueDate: "desc" as const },
        }
      : paymentScope?.playerUserId
        ? {
            where: { player: { userId: paymentScope.playerUserId } },
            orderBy: { dueDate: "desc" as const },
          }
        : { orderBy: { dueDate: "desc" as const } };

    return this.prisma.team.findUniqueOrThrow({
      where: { id, organizationId },
      include: {
        organization: { select: { id: true, name: true, slug: true } },
        players: {
          include: {
            user: { select: { id: true, firstName: true, lastName: true, email: true, birthDate: true } },
            payments: paymentsInclude,
            // Only used to recognise the caller's own children.
            parents: { where: { parentId: paymentScope?.parentUserId ?? undefined }, select: { parentId: true } },
          },
          orderBy: { user: { lastName: "asc" } },
        },
        coaches: { include: { coach: { include: { user: { select: { firstName: true, lastName: true, email: true } } } } } },
        directors: { include: { director: { select: { firstName: true, lastName: true, email: true } } } },
        _count: { select: { players: true, coaches: true, directors: true, trainings: true, homeMatches: true } },
      },
    });
  }

  create(data: Prisma.TeamUncheckedCreateInput) {
    return this.prisma.team.create({ data });
  }

  update(id: string, organizationId: string, data: Prisma.TeamUpdateInput) {
    return this.prisma.team.update({
      where: { id, organizationId },
      data,
      include: { _count: { select: { players: true, coaches: true, directors: true } } },
    });
  }

  delete(id: string, organizationId: string) {
    return this.prisma.team.delete({ where: { id, organizationId } });
  }
}
