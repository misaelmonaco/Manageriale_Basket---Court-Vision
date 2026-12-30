import { Injectable } from "@nestjs/common";
import { ProfileAssignmentStatus, Prisma, Role } from "@prisma/client";
import { PrismaService } from "../../prisma/prisma.service";

@Injectable()
export class UnassignedRepository {
  constructor(private readonly prisma: PrismaService) {}

  findPlayers(where: Prisma.PlayerWhereInput) {
    return this.prisma.player.findMany({
      where,
      include: {
        user: { select: { id: true, firstName: true, lastName: true, email: true, role: true, organizationId: true } },
        organization: { select: { id: true, name: true, slug: true } },
        team: { select: { id: true, name: true, season: true, organizationId: true } },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  findCoaches(where: Prisma.CoachWhereInput) {
    return this.prisma.coach.findMany({
      where,
      include: {
        user: { select: { id: true, firstName: true, lastName: true, email: true, role: true, organizationId: true } },
        organization: { select: { id: true, name: true, slug: true } },
        teams: { include: { team: { select: { id: true, name: true, season: true, organizationId: true } } } },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  findDirectors(where: Prisma.UserWhereInput) {
    return this.prisma.user.findMany({
      where,
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        role: true,
        organizationId: true,
        organization: { select: { id: true, name: true, slug: true } },
        directorTeams: { include: { team: { select: { id: true, name: true, season: true, organizationId: true } } } },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  playerSvincolatiWhere(organizationId?: string): Prisma.PlayerWhereInput {
    const available: Prisma.PlayerWhereInput = {
      OR: [{ assignmentStatus: ProfileAssignmentStatus.UNASSIGNED }, { teamId: null }],
    };
    return this.withinReach(organizationId, available);
  }

  coachSvincolatiWhere(organizationId?: string): Prisma.CoachWhereInput {
    const available: Prisma.CoachWhereInput = {
      OR: [{ assignmentStatus: ProfileAssignmentStatus.UNASSIGNED }, { teams: { none: {} } }],
    };
    return this.withinReach(organizationId, available);
  }

  /** A director sees who has no club yet and their own members, never those of another club. */
  private withinReach<T extends object>(organizationId: string | undefined, available: T) {
    if (!organizationId) return { OR: [{ organizationId: null }, available] };
    return { OR: [{ organizationId: null }, { organizationId, ...available }] };
  }

  directorSvincolatiWhere(organizationId: string | undefined, currentUserId: string): Prisma.UserWhereInput {
    return {
      role: Role.DIRECTOR,
      isActive: true,
      id: { not: currentUserId },
      directorTeams: { none: {} },
      ...(organizationId ? { organizationId } : {}),
    };
  }
}
