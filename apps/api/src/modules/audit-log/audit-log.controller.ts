import { Controller, Get, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { Role } from "@prisma/client";
import { CurrentUser } from "../../shared/auth/current-user.decorator";
import { RequestUser } from "../../shared/auth/request-user.type";
import { PageQueryDto } from "../../shared/pagination/page-query.dto";
import { Roles } from "../../shared/rbac/roles.decorator";
import { AuditLogService } from "./audit-log.service";

@ApiTags("Audit log")
@ApiBearerAuth()
@Controller("audit-log")
export class AuditLogController {
  constructor(private readonly service: AuditLogService) {}

  @Get()
  @Roles(Role.SUPER_ADMIN, Role.DIRECTOR)
  findAll(@CurrentUser() user: RequestUser, @Query() query: PageQueryDto) {
    return this.service.findAll(user, query);
  }
}
