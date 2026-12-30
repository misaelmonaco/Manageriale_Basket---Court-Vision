import { ForbiddenException, Injectable } from "@nestjs/common";
import { PaymentStatus, Role } from "@prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { RequestUser } from "../../shared/auth/request-user.type";

@Injectable()
export class OverviewService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview(user: RequestUser) {
    if (user.role === Role.SUPER_ADMIN) return this.superAdminOverview();
    if (!user.organizationId) throw new ForbiddenException("User is not attached to an organization.");
    if (user.role === Role.DIRECTOR) return this.directorOverview(user.organizationId);
    if (user.role === Role.COACH) return this.coachOverview(user.sub, user.organizationId);
    return this.familyOverview(user, user.organizationId);
  }

  private async superAdminOverview() {
    const [organizations, totals] = await this.prisma.$transaction([
      this.prisma.organization.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          _count: { select: { users: true, teams: true, players: true, coaches: true, matches: true, payments: true } },
        },
      }),
      this.prisma.organization.count(),
    ]);

    return { role: Role.SUPER_ADMIN, totals: { organizations: totals }, organizations };
  }

  private async directorOverview(organizationId: string) {
    const now = new Date();
    const nextMonth = new Date(now);
    nextMonth.setMonth(nextMonth.getMonth() + 1);

    const [
      matches,
      trainings,
      totalPlayers,
      playersWithDuePayments,
      paymentTotals,
      receivedPaymentTotals,
      pendingPaymentTotals,
      expenseTotals,
    ] = await this.prisma.$transaction([
      this.prisma.match.findMany({
        where: { organizationId, startsAt: { gte: now, lt: nextMonth } },
        include: { homeTeam: { select: { id: true, name: true, season: true } } },
        orderBy: { startsAt: "asc" },
      }),
      this.prisma.training.findMany({
        where: { organizationId, startsAt: { gte: now, lt: nextMonth } },
        include: { team: { select: { id: true, name: true, season: true } } },
        orderBy: { startsAt: "asc" },
      }),
      this.prisma.player.count({ where: { organizationId } }),
      this.prisma.player.count({
        where: {
          organizationId,
          payments: { some: { status: { in: [PaymentStatus.DUE, PaymentStatus.OVERDUE] } } },
        },
      }),
      this.prisma.payment.aggregate({
        where: { organizationId, status: { not: PaymentStatus.CANCELLED } },
        _sum: { amountCents: true },
      }),
      this.prisma.payment.aggregate({
        where: { organizationId, status: PaymentStatus.PAID },
        _sum: { amountCents: true },
      }),
      this.prisma.payment.aggregate({
        where: { organizationId, status: { in: [PaymentStatus.DUE, PaymentStatus.OVERDUE] } },
        _sum: { amountCents: true },
      }),
      this.prisma.expense.aggregate({
        where: { organizationId },
        _sum: { amountCents: true },
      }),
    ]);

    return {
      role: Role.DIRECTOR,
      totals: {
        totalPlayers,
        playersWithDuePayments,
        matches: matches.length,
        trainings: trainings.length,
        paymentAmountCents: paymentTotals._sum.amountCents ?? 0,
        receivedPaymentAmountCents: receivedPaymentTotals._sum.amountCents ?? 0,
        pendingPaymentAmountCents: pendingPaymentTotals._sum.amountCents ?? 0,
        expenseAmountCents: expenseTotals._sum.amountCents ?? 0,
      },
      matches,
      trainings,
    };
  }

  private async coachOverview(userId: string, organizationId: string) {
    const now = new Date();
    const nextWeek = new Date(now);
    nextWeek.setDate(nextWeek.getDate() + 7);

    const coach = await this.prisma.coach.findUnique({ where: { userId }, include: { teams: true } });
    const teamIds = coach?.teams.map((team) => team.teamId) ?? [];
    const teamFilter = teamIds.length ? { in: teamIds } : undefined;

    const [trainings, matches] = await this.prisma.$transaction([
      this.prisma.training.findMany({
        where: { organizationId, startsAt: { gte: now, lt: nextWeek }, ...(teamFilter ? { teamId: teamFilter } : {}) },
        include: { team: { select: { id: true, name: true, season: true } } },
        orderBy: { startsAt: "asc" },
      }),
      this.prisma.match.findMany({
        where: { organizationId, startsAt: { gte: now }, ...(teamFilter ? { homeTeamId: teamFilter } : {}) },
        include: { homeTeam: { select: { id: true, name: true, season: true } } },
        orderBy: { startsAt: "asc" },
        take: 6,
      }),
    ]);

    return { role: Role.COACH, totals: { trainings: trainings.length, matches: matches.length }, trainings, matches };
  }

  /** A player sees their own data, a parent the sum of all linked children. */
  private async familyOverview(user: RequestUser, organizationId: string) {
    const players = await this.prisma.player.findMany({
      where: {
        organizationId,
        ...(user.role === Role.PARENT ? { parents: { some: { parentId: user.sub } } } : { userId: user.sub }),
      },
      select: { id: true, teamId: true },
    });
    const playerIds = players.map((player) => player.id);
    // Without a team the list is empty and matches nothing: never fall back to
    // the events of the whole organization.
    const teamIds = players.map((player) => player.teamId).filter((id): id is string => Boolean(id));

    const now = new Date();

    const [trainings, matches, payments] = await this.prisma.$transaction([
      this.prisma.training.findMany({
        where: { organizationId, startsAt: { gte: now }, teamId: { in: teamIds } },
        include: { team: { select: { id: true, name: true, season: true } } },
        orderBy: { startsAt: "asc" },
        take: 8,
      }),
      this.prisma.match.findMany({
        where: { organizationId, startsAt: { gte: now }, homeTeamId: { in: teamIds } },
        include: { homeTeam: { select: { id: true, name: true, season: true } } },
        orderBy: { startsAt: "asc" },
        take: 8,
      }),
      this.prisma.payment.findMany({
        where: { organizationId, playerId: { in: playerIds }, status: { in: [PaymentStatus.DUE, PaymentStatus.OVERDUE] } },
        orderBy: { dueDate: "asc" },
      }),
    ]);

    return { role: user.role, totals: { trainings: trainings.length, matches: matches.length, payments: payments.length }, trainings, matches, payments };
  }
}
