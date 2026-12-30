import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from "@nestjs/common";
import { Request } from "express";
import { Observable, tap } from "rxjs";
import { PrismaService } from "../../prisma/prisma.service";
import { RequestUser } from "../auth/request-user.type";
import { getTenantId, getTenantSlug } from "../tenant/tenant-context";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * Records every successful change made by a signed-in user. Only the route is
 * stored, never the body, which may contain passwords or personal data.
 */
@Injectable()
export class AuditLogInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditLogInterceptor.name);

  constructor(private readonly prisma: PrismaService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<Request & { user?: RequestUser }>();
    const user = request.user;
    if (!user || request.method === "GET" || request.path.endsWith("/auth/logout")) return next.handle();

    const slug = getTenantSlug();
    const tenantId = getTenantId();
    return next.handle().pipe(
      tap((result) => {
        const createdId = (result as { id?: unknown } | null)?.id;
        const path =
          request.method === "POST" && typeof createdId === "string" ? `${request.path}#${createdId}` : request.path;
        // Not awaited: a logging failure must not undo a completed change.
        void this.record(user, request.method, path, slug, tenantId);
      }),
    );
  }

  private async record(user: RequestUser, method: string, path: string, slug?: string, tenantId?: string) {
    try {
      const organizationId = user.organizationId ?? (await this.selectedOrganization(slug, tenantId));
      await this.prisma.auditLog.create({ data: { organizationId, userId: user.sub, role: user.role, method, path } });
    } catch (error) {
      this.logger.error(`Audit entry for ${method} ${path} could not be saved.`, error);
    }
  }

  /** A SUPER_ADMIN has no organization of their own and selects one by header. */
  private async selectedOrganization(slug?: string, tenantId?: string) {
    if (slug) {
      const organization = await this.prisma.organization.findUnique({ where: { slug }, select: { id: true } });
      return organization?.id ?? null;
    }
    return tenantId && UUID.test(tenantId) ? tenantId : null;
  }
}
