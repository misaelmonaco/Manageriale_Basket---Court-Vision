import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../../prisma/prisma.service";
import { RequestUser } from "../../shared/auth/request-user.type";
import { PageQueryDto } from "../../shared/pagination/page-query.dto";
import { TenantService } from "../../shared/tenant/tenant.service";

const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class AuditLogService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AuditLogService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantService,
    private readonly config: ConfigService,
  ) {}

  onModuleInit() {
    void this.deleteExpired();
    this.timer = setInterval(() => void this.deleteExpired(), DAY_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  async findAll(user: RequestUser, query: PageQueryDto) {
    const where = { organizationId: await this.tenant.resolveForUserOrSlug(user) };
    const [entries, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    // Entries outlive the accounts they name, hence no relation to join.
    const users = await this.prisma.user.findMany({
      where: { id: { in: entries.map((entry) => entry.userId) } },
      select: { id: true, firstName: true, lastName: true },
    });
    const names = new Map(users.map((item) => [item.id, `${item.firstName} ${item.lastName}`.trim()]));
    const data = entries.map((entry) => ({ ...entry, userName: names.get(entry.userId) ?? null }));
    return { data, total, page: query.page, pageSize: query.pageSize };
  }

  async deleteExpired() {
    const days = Number(this.config.get("AUDIT_LOG_RETENTION_DAYS") || 365);
    if (!Number.isFinite(days) || days < 1) {
      this.logger.warn("AUDIT_LOG_RETENTION_DAYS is not valid: no audit entry was deleted.");
      return;
    }
    try {
      await this.prisma.auditLog.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - days * DAY_MS) } } });
    } catch (error) {
      this.logger.error("Expired audit entries could not be deleted.", error);
    }
  }
}
