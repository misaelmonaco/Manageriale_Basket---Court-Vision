import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { DocumentAudience, Prisma, Role } from "@prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { RequestUser } from "../../shared/auth/request-user.type";
import { DocumentStorageService } from "../../shared/storage/document-storage.service";
import { TenantService } from "../../shared/tenant/tenant.service";
import { CreateDocumentDto } from "./dto/create-document.dto";

/** Everything but `storageKey`, which holds the whole file. */
const documentSummarySelect = {
  id: true,
  organizationId: true,
  name: true,
  mimeType: true,
  audience: true,
  uploadedById: true,
  createdAt: true,
  uploadedBy: { select: { id: true, firstName: true, lastName: true, email: true, role: true } },
} satisfies Prisma.DocumentSelect;

@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantService,
    private readonly storage: DocumentStorageService,
  ) {}

  async findAll(user: RequestUser) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    return this.prisma.document.findMany({
      where: this.visibleWhere(user, organizationId),
      select: documentSummarySelect,
      orderBy: { createdAt: "desc" }
    });
  }

  async findContent(user: RequestUser, id: string) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    const document = await this.prisma.document.findFirst({
      where: { AND: [{ id }, this.visibleWhere(user, organizationId)] },
      select: { name: true, mimeType: true, storageKey: true }
    });
    if (!document) throw new NotFoundException("Document not found.");
    return { ...document, storageKey: await this.storage.load(document.storageKey, document.mimeType) };
  }

  async create(user: RequestUser, dto: CreateDocumentDto) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    const audience = this.resolveAudience(user, dto.audience);
    const storageKey = await this.storage.save(organizationId, dto.storageKey, dto.mimeType);
    try {
      return await this.prisma.document.create({
        data: { ...dto, storageKey, audience, uploadedById: user.sub, organizationId },
        select: documentSummarySelect
      });
    } catch (error) {
      await this.storage.remove([storageKey]);
      throw error;
    }
  }

  /**
   * Directors clean up anything in their organization; everyone else may only
   * remove what they uploaded themselves.
   */
  async remove(user: RequestUser, id: string) {
    const organizationId = await this.tenant.resolveForUserOrSlug(user);
    const document = await this.prisma.document.findFirst({
      where: { id, organizationId },
      select: { id: true, uploadedById: true },
    });
    if (!document) throw new NotFoundException("Document not found.");

    const isManager = user.role === Role.SUPER_ADMIN || user.role === Role.DIRECTOR;
    if (!isManager && document.uploadedById !== user.sub) {
      throw new ForbiddenException("You can only delete documents you uploaded.");
    }

    const { storageKey } = await this.prisma.document.delete({
      where: { id: document.id },
      select: { storageKey: true },
    });
    await this.storage.remove([storageKey]);
    return { id: document.id };
  }

  private resolveAudience(user: RequestUser, audience?: DocumentAudience) {
    if (user.role === Role.PLAYER) return DocumentAudience.DIRECTORS;
    if (user.role === Role.DIRECTOR || user.role === Role.SUPER_ADMIN) return audience ?? DocumentAudience.COACHES_PLAYERS;
    throw new ForbiddenException("Only directors and players can upload documents.");
  }

  private visibleWhere(user: RequestUser, organizationId: string): Prisma.DocumentWhereInput {
    if (user.role === Role.SUPER_ADMIN || user.role === Role.DIRECTOR) return { organizationId };

    if (user.role === Role.COACH) {
      return {
        organizationId,
        OR: [
          { audience: DocumentAudience.COACHES },
          { audience: DocumentAudience.COACHES_PLAYERS },
          { audience: DocumentAudience.ALL },
          { uploadedById: user.sub }
        ]
      };
    }

    if (user.role === Role.PLAYER) {
      return {
        organizationId,
        OR: [
          { audience: DocumentAudience.PLAYERS },
          { audience: DocumentAudience.COACHES_PLAYERS },
          { audience: DocumentAudience.ALL },
          { uploadedById: user.sub }
        ]
      };
    }

    return { organizationId, audience: DocumentAudience.ALL };
  }
}
