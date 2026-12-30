import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { AttendanceStatus, NotificationType, Prisma, Role } from "@prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { RequestUser } from "../../shared/auth/request-user.type";
import { DateRangeQueryDto, startsAtRange } from "../../shared/pagination/date-range-query.dto";
import { TenantService } from "../../shared/tenant/tenant.service";
import { CreateTrainingDto } from "./dto/create-training.dto";
import { UpdateTrainingDto } from "./dto/update-training.dto";
import { formatTrainingTime, TrainingNotifierService } from "./training-notifier.service";

/** Kept in step with the training, so that the notice never shows an old time. */
function noticeText(training: { title: string; startsAt: Date; location: string }) {
  return {
    title: `Nuovo allenamento: ${training.title}`,
    body: `${formatTrainingTime(training.startsAt)}, ${training.location}. Indica nel calendario se sarai presente o assente.`,
  };
}

@Injectable()
export class TrainingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantService,
    private readonly notifier: TrainingNotifierService,
  ) {}

  async findAll(user: RequestUser, query: DateRangeQueryDto) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    const where = { ...this.visibilityWhere(user, organizationId), ...startsAtRange(query) };
    const [trainings, total] = await this.prisma.$transaction([
      this.prisma.training.findMany({
        where,
        include: {
          team: { include: { _count: { select: { players: true } } } },
          attendances: { select: { status: true, player: { select: { userId: true, teamId: true } } } },
        },
        orderBy: { startsAt: "asc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.training.count({ where }),
    ]);

    const data = trainings.map(({ attendances, team: { _count, ...team }, ...training }) => {
      const base = { ...training, team };
      // Families see the training, not who else is coming.
      if (user.role === Role.PARENT) return base;
      if (user.role === Role.PLAYER) {
        return { ...base, myAttendance: attendances.find((item) => item.player.userId === user.sub)?.status ?? null };
      }
      const present = attendances.filter((item) => item.status === AttendanceStatus.PRESENT).length;
      // Who has since left the team keeps their answer, but is not expected to give one.
      const answeredInTeam = attendances.filter((item) => item.player.teamId === training.teamId).length;
      return {
        ...base,
        attendance: { present, absent: attendances.length - present, pending: _count.players - answeredInTeam },
      };
    });
    return { data, total, page: query.page, pageSize: query.pageSize };
  }

  async create(user: RequestUser, dto: CreateTrainingDto) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    await this.assertTeamInTenant(organizationId, dto.teamId);
    this.assertChronological(dto.startsAt, dto.endsAt);
    // A session entered after the fact needs neither a notice nor an answer.
    const upcoming = dto.startsAt > new Date();
    const training = await this.prisma.training.create({
      data: {
        ...dto,
        organizationId,
        ...(upcoming
          ? { notifications: { create: { organizationId, type: NotificationType.TRAINING, ...noticeText(dto) } } }
          : {}),
      },
    });
    if (upcoming) void this.notifier.enqueueCreated(training.id);
    return training;
  }

  async findOne(user: RequestUser, id: string) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    const training = await this.prisma.training.findUniqueOrThrow({ where: { id, organizationId }, include: { team: true } });

    if (user.role === Role.PLAYER || user.role === Role.PARENT) {
      const allowed = await this.prisma.training.count({
        where: { id, ...this.visibilityWhere(user, organizationId) },
      });
      if (allowed !== 1) {
        throw new ForbiddenException("You can only view trainings for your team.");
      }
    }

    return training;
  }

  async update(user: RequestUser, id: string, dto: UpdateTrainingDto) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    if (dto.teamId) await this.assertTeamInTenant(organizationId, dto.teamId);

    // Only one of the two bounds may be supplied, so the missing side is read
    // from the stored session before the order is checked.
    const current = await this.prisma.training.findUniqueOrThrow({ where: { id, organizationId } });
    this.assertChronological(dto.startsAt ?? current.startsAt, dto.endsAt ?? current.endsAt);

    // An answer holds for one team at one time: if either changes, it is asked again.
    const moved =
      (dto.teamId !== undefined && dto.teamId !== current.teamId) ||
      (dto.startsAt !== undefined && dto.startsAt.getTime() !== current.startsAt.getTime()) ||
      (dto.endsAt !== undefined && dto.endsAt.getTime() !== current.endsAt.getTime());

    return this.prisma.training.update({
      where: { id, organizationId },
      data: {
        ...dto,
        ...(moved ? { attendances: { deleteMany: {} } } : {}),
        notifications: {
          updateMany: {
            where: {},
            data: noticeText({
              title: dto.title ?? current.title,
              startsAt: dto.startsAt ?? current.startsAt,
              location: dto.location ?? current.location,
            }),
          },
        },
      },
      include: { team: true },
    });
  }

  /** The trainings the player still has to answer, soonest first. */
  async pendingAttendance(user: RequestUser) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    return this.prisma.training.findMany({
      where: {
        ...this.visibilityWhere(user, organizationId),
        startsAt: { gt: new Date() },
        attendances: { none: { player: { userId: user.sub } } },
      },
      select: { id: true, title: true, startsAt: true, endsAt: true, location: true, team: { select: { name: true } } },
      orderBy: { startsAt: "asc" },
    });
  }

  async setAttendance(user: RequestUser, id: string, status: AttendanceStatus) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    const training = await this.prisma.training.findFirst({
      where: { id, ...this.visibilityWhere(user, organizationId) },
      select: { startsAt: true },
    });
    const player = await this.prisma.player.findUnique({ where: { userId: user.sub }, select: { id: true } });
    if (!training || !player) throw new NotFoundException("Allenamento non trovato.");
    if (training.startsAt <= new Date()) {
      throw new BadRequestException("L'allenamento è già iniziato: non puoi più cambiare la risposta.");
    }

    const answer = { status, respondedAt: new Date() };
    return this.prisma.trainingAttendance.upsert({
      where: { trainingId_playerId: { trainingId: id, playerId: player.id } },
      create: { trainingId: id, playerId: player.id, ...answer },
      update: answer,
    });
  }

  /** Everyone in the team, answered or not, plus who answered and then left it. */
  async attendance(user: RequestUser, id: string) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    const training = await this.prisma.training.findUniqueOrThrow({
      where: { id, organizationId },
      select: { teamId: true },
    });
    const players = await this.prisma.player.findMany({
      where: { organizationId, OR: [{ teamId: training.teamId }, { attendances: { some: { trainingId: id } } }] },
      select: {
        id: true,
        jerseyNumber: true,
        user: { select: { firstName: true, lastName: true } },
        attendances: { where: { trainingId: id }, select: { status: true, respondedAt: true } },
      },
      orderBy: { user: { lastName: "asc" } },
    });
    return players.map(({ attendances: [answer], user: account, ...player }) => ({
      ...player,
      name: [account?.firstName, account?.lastName].filter(Boolean).join(" "),
      status: answer?.status ?? null,
      respondedAt: answer?.respondedAt ?? null,
    }));
  }

  private assertChronological(startsAt: Date, endsAt: Date) {
    if (endsAt <= startsAt) throw new BadRequestException("A training cannot end before it starts.");
  }

  async remove(user: RequestUser, id: string) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    return this.prisma.training.delete({ where: { id, organizationId } });
  }

  private visibilityWhere(user: RequestUser, organizationId: string): Prisma.TrainingWhereInput {
    if (user.role === Role.PLAYER) {
      return { organizationId, team: { players: { some: { userId: user.sub } } } };
    }
    if (user.role === Role.PARENT) {
      return { organizationId, team: { players: { some: { parents: { some: { parentId: user.sub } } } } } };
    }
    return { organizationId };
  }

  private async assertTeamInTenant(organizationId: string, teamId: string) {
    const count = await this.prisma.team.count({ where: { id: teamId, organizationId } });
    if (count !== 1) throw new ForbiddenException("Team does not belong to this organization.");
  }
}
