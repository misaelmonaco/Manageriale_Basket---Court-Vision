import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Prisma, Role } from "@prisma/client";
import * as bcrypt from "bcrypt";
import { PrismaService } from "../../prisma/prisma.service";
import { RequestUser } from "../../shared/auth/request-user.type";
import { PageQueryDto } from "../../shared/pagination/page-query.dto";
import { safeUserSelect } from "../../shared/prisma/safe-user.select";
import { DocumentStorageService } from "../../shared/storage/document-storage.service";
import { TenantService } from "../../shared/tenant/tenant.service";
import { AddParentDto } from "./dto/add-parent.dto";
import { CreatePlayerDto } from "./dto/create-player.dto";
import { UpdatePlayerDto } from "./dto/update-player.dto";
import { PlayersRepository } from "./players.repository";

@Injectable()
export class PlayersService {
  constructor(
    private readonly repository: PlayersRepository,
    private readonly tenant: TenantService,
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly storage: DocumentStorageService,
  ) {}

  async findAll(user: RequestUser, query: PageQueryDto) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    const scopeWhere = this.visibilityScope(user);
    const [data, total] = await Promise.all([
      this.repository.findMany(organizationId, query, scopeWhere),
      this.repository.count(organizationId, scopeWhere),
    ]);
    return { data, total, page: query.page, pageSize: query.pageSize };
  }

  async findOne(user: RequestUser, id: string) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    const player = await this.repository.findOne(id, organizationId);

    if (user.role === Role.PLAYER && player.userId !== user.sub) {
      throw new ForbiddenException("You can only view your own player profile.");
    }
    if (user.role === Role.PARENT && !player.parents.some((link) => link.parentId === user.sub)) {
      throw new ForbiddenException("You can only view player profiles of your linked children.");
    }

    // Coaches have no access to payments anywhere else in the API.
    if (user.role === Role.COACH) return { ...player, payments: undefined };
    return player;
  }

  async create(user: RequestUser, dto: CreatePlayerDto) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user, dto.organizationSlug);
    const { organizationSlug, username, password, firstName, lastName, ...playerDto } = dto;
    void organizationSlug;
    void lastName;

    if (playerDto.teamId) {
      const teams = await this.repository.countTenantTeams(organizationId, [playerDto.teamId]);
      if (teams !== 1) throw new ForbiddenException("Team does not belong to this organization.");
    }

    if (dto.userId) {
      await this.assertTenantRelations(organizationId, playerDto);
      return this.repository.create({ ...playerDto, userId: dto.userId, organizationId });
    }

    const normalizedUsername = username?.trim().toLowerCase();
    if (!normalizedUsername || !password) {
      throw new BadRequestException("Username and temporary password are required.");
    }
    const normalizedFirstName = firstName?.trim();
    if (!normalizedFirstName) {
      throw new BadRequestException("First name is required.");
    }

    const existing = await this.prisma.user.findFirst({
      where: { username: { equals: normalizedUsername, mode: "insensitive" } },
    });
    if (existing) {
      throw new ConflictException("Questo username è già in uso.");
    }

    const passwordHash = await this.hashSecret(password);
    return this.prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          organizationId,
          username: normalizedUsername,
          email: null,
          emailVerifiedAt: null,
          mustCompleteOnboarding: true,
          passwordHash,
          firstName: normalizedFirstName,
          lastName: dto.lastName?.trim() ?? "",
          birthDate: dto.birthDate,
          role: Role.PLAYER,
        },
      });

      return tx.player.create({
        data: {
          ...playerDto,
          userId: createdUser.id,
          organizationId,
        },
        include: {
          user: {
            select: {
              id: true,
              username: true,
              firstName: true,
              lastName: true,
              email: true,
              mustCompleteOnboarding: true,
              emailVerifiedAt: true,
            },
          },
          team: { select: { id: true, name: true, category: true, season: true } },
        },
      });
    });
  }

  async update(user: RequestUser, id: string, dto: UpdatePlayerDto) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    if (dto.teamId) {
      const teams = await this.repository.countTenantTeams(organizationId, [dto.teamId]);
      if (teams !== 1) throw new ForbiddenException("Team does not belong to this organization.");
    }

    return this.repository.update(id, organizationId, dto);
  }

  async remove(user: RequestUser, id: string) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    // Their documents go with the login: the files kept outside the database too.
    const files = await this.storage.externalKeys({ organizationId, uploadedBy: { player: { id } } });
    const removed = await this.prisma.$transaction(async (tx) => {
      const player = await tx.player.delete({ where: { id, organizationId } });
      // The login goes with the profile. The role filter keeps any other kind
      // of account that may have been linked by hand.
      if (player.userId) {
        await tx.user.deleteMany({ where: { id: player.userId, organizationId, role: Role.PLAYER } });
      }
      return { id: player.id };
    });
    await this.storage.remove(files);
    return removed;
  }

  async findParents(user: RequestUser) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    return this.prisma.user.findMany({
      where: { organizationId, role: Role.PARENT },
      select: { ...safeUserSelect, username: true },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    });
  }

  /** Links an existing parent, or creates the account when no id is given. */
  async addParent(user: RequestUser, playerId: string, dto: AddParentDto) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    await this.assertPlayerInTenant(organizationId, playerId);

    if (dto.parentId) {
      const parents = await this.prisma.user.count({
        where: { id: dto.parentId, organizationId, role: Role.PARENT },
      });
      if (parents !== 1) throw new ForbiddenException("Il genitore non appartiene a questa società.");
      await this.prisma.playerParent.upsert({
        where: { playerId_parentId: { playerId, parentId: dto.parentId } },
        update: {},
        create: { playerId, parentId: dto.parentId },
      });
      return { id: dto.parentId };
    }

    const username = dto.username?.trim().toLowerCase();
    const firstName = dto.firstName?.trim();
    if (!username || !dto.password || !firstName) {
      throw new BadRequestException("Nome, username e password temporanea sono obbligatori.");
    }
    const existing = await this.prisma.user.findFirst({
      where: { username: { equals: username, mode: "insensitive" } },
    });
    if (existing) throw new ConflictException("Questo username è già in uso.");

    return this.prisma.user.create({
      data: {
        organizationId,
        username,
        email: null,
        mustCompleteOnboarding: true,
        passwordHash: await this.hashSecret(dto.password),
        firstName,
        lastName: dto.lastName?.trim() ?? "",
        role: Role.PARENT,
        parentLinks: { create: { playerId } },
      },
      select: { ...safeUserSelect, username: true },
    });
  }

  async removeParent(user: RequestUser, playerId: string, parentId: string) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    await this.assertPlayerInTenant(organizationId, playerId);
    await this.prisma.playerParent.delete({ where: { playerId_parentId: { playerId, parentId } } });
    return { success: true };
  }

  private async assertPlayerInTenant(organizationId: string, playerId: string) {
    const count = await this.prisma.player.count({ where: { id: playerId, organizationId } });
    if (count !== 1) throw new NotFoundException("Player not found.");
  }

  private visibilityScope(user: RequestUser): Prisma.PlayerWhereInput | undefined {
    if (user.role === Role.PLAYER) return { userId: user.sub };
    if (user.role === Role.PARENT) return { parents: { some: { parentId: user.sub } } };
    return undefined;
  }

  private async assertTenantRelations(organizationId: string, dto: { userId?: string; teamId?: string }) {
    if (dto.userId && (await this.repository.countTenantUsers(organizationId, [dto.userId])) !== 1) {
      throw new ForbiddenException("User does not belong to this organization.");
    }

    if (dto.teamId && (await this.repository.countTenantTeams(organizationId, [dto.teamId])) !== 1) {
      throw new ForbiddenException("Team does not belong to this organization.");
    }
  }

  private hashSecret(value: string) {
    return bcrypt.hash(value, Number(this.config.get("BCRYPT_SALT_ROUNDS") ?? 12));
  }
}
