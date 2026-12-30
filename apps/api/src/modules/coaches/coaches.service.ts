import { BadRequestException, ConflictException, ForbiddenException, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Role } from "@prisma/client";
import * as bcrypt from "bcrypt";
import { PrismaService } from "../../prisma/prisma.service";
import { RequestUser } from "../../shared/auth/request-user.type";
import { DocumentStorageService } from "../../shared/storage/document-storage.service";
import { TenantService } from "../../shared/tenant/tenant.service";
import { CreateCoachDto } from "./dto/create-coach.dto";
import { UpdateCoachDto } from "./dto/update-coach.dto";

const coachUserSelect = {
  id: true,
  username: true,
  firstName: true,
  lastName: true,
  email: true,
  mustCompleteOnboarding: true,
  emailVerifiedAt: true,
} as const;

@Injectable()
export class CoachesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantService,
    private readonly config: ConfigService,
    private readonly storage: DocumentStorageService,
  ) {}

  async findAll(user: RequestUser) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    return this.prisma.coach.findMany({
      where: { organizationId },
      include: { user: { select: coachUserSelect }, teams: true }
    });
  }

  async findOne(user: RequestUser, id: string) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    return this.prisma.coach.findUniqueOrThrow({
      where: { id, organizationId },
      include: { user: { select: coachUserSelect }, teams: true },
    });
  }

  async update(user: RequestUser, id: string, dto: UpdateCoachDto) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    return this.prisma.coach.update({
      where: { id, organizationId },
      data: dto,
      include: { user: { select: coachUserSelect }, teams: true },
    });
  }

  async create(user: RequestUser, dto: CreateCoachDto) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user, dto.organizationSlug);

    if (dto.userId) {
      await this.assertUserInTenant(organizationId, dto.userId);
      return this.prisma.coach.create({
        data: { userId: dto.userId, licenseNumber: dto.licenseNumber, organizationId },
        include: { user: { select: coachUserSelect }, teams: true },
      });
    }

    const username = dto.username?.trim().toLowerCase();
    if (!username || !dto.password) {
      throw new BadRequestException("Username and temporary password are required.");
    }
    const firstName = dto.firstName?.trim();
    if (!firstName) {
      throw new BadRequestException("First name is required.");
    }

    const existing = await this.prisma.user.findFirst({
      where: { username: { equals: username, mode: "insensitive" } }
    });
    if (existing) throw new ConflictException("Questo username è già in uso.");

    const passwordHash = await bcrypt.hash(dto.password, Number(this.config.get("BCRYPT_SALT_ROUNDS") ?? 12));
    return this.prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          organizationId,
          username,
          email: null,
          emailVerifiedAt: null,
          mustCompleteOnboarding: true,
          passwordHash,
          firstName,
          lastName: dto.lastName?.trim() ?? "",
          role: Role.COACH,
        },
      });

      return tx.coach.create({
        data: { userId: createdUser.id, licenseNumber: dto.licenseNumber, organizationId },
        include: { user: { select: coachUserSelect }, teams: true },
      });
    });
  }

  async remove(user: RequestUser, id: string) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    // Their documents go with the login: the files kept outside the database too.
    const files = await this.storage.externalKeys({ organizationId, uploadedBy: { coach: { id } } });
    const removed = await this.prisma.$transaction(async (tx) => {
      const coach = await tx.coach.delete({ where: { id, organizationId } });
      // The login goes with the profile, but only if it is a coach account.
      await tx.user.deleteMany({ where: { id: coach.userId, organizationId, role: Role.COACH } });
      return { id: coach.id };
    });
    await this.storage.remove(files);
    return removed;
  }

  private async assertUserInTenant(organizationId: string, userId: string) {
    const count = await this.prisma.user.count({ where: { id: userId, organizationId } });
    if (count !== 1) throw new ForbiddenException("User does not belong to this organization.");
  }
}
