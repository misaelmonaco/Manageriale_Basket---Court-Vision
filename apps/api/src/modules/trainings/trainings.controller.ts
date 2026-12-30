import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { Role } from "@prisma/client";
import { CurrentUser } from "../../shared/auth/current-user.decorator";
import { RequestUser } from "../../shared/auth/request-user.type";
import { DateRangeQueryDto } from "../../shared/pagination/date-range-query.dto";
import { Roles } from "../../shared/rbac/roles.decorator";
import { CreateTrainingDto } from "./dto/create-training.dto";
import { SetAttendanceDto } from "./dto/set-attendance.dto";
import { UpdateTrainingDto } from "./dto/update-training.dto";
import { TrainingsService } from "./trainings.service";

@ApiTags("Trainings")
@ApiBearerAuth()
@Controller("trainings")
export class TrainingsController {
  constructor(private readonly service: TrainingsService) {}

  @Get()
  @Roles(Role.SUPER_ADMIN, Role.DIRECTOR, Role.COACH, Role.PLAYER, Role.PARENT)
  findAll(@CurrentUser() user: RequestUser, @Query() query: DateRangeQueryDto) {
    return this.service.findAll(user, query);
  }

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.DIRECTOR, Role.COACH)
  create(@CurrentUser() user: RequestUser, @Body() dto: CreateTrainingDto) {
    return this.service.create(user, dto);
  }

  /** Declared before ":id", which would otherwise match it. */
  @Get("pending-attendance")
  @Roles(Role.PLAYER)
  pendingAttendance(@CurrentUser() user: RequestUser) {
    return this.service.pendingAttendance(user);
  }

  @Get(":id/attendance")
  @Roles(Role.SUPER_ADMIN, Role.DIRECTOR, Role.COACH)
  attendance(@CurrentUser() user: RequestUser, @Param("id") id: string) {
    return this.service.attendance(user, id);
  }

  @Put(":id/attendance")
  @Roles(Role.PLAYER)
  setAttendance(@CurrentUser() user: RequestUser, @Param("id") id: string, @Body() dto: SetAttendanceDto) {
    return this.service.setAttendance(user, id, dto.status);
  }

  @Get(":id")
  @Roles(Role.SUPER_ADMIN, Role.DIRECTOR, Role.COACH, Role.PLAYER, Role.PARENT)
  findOne(@CurrentUser() user: RequestUser, @Param("id") id: string) {
    return this.service.findOne(user, id);
  }

  @Patch(":id")
  @Roles(Role.SUPER_ADMIN, Role.DIRECTOR, Role.COACH)
  update(@CurrentUser() user: RequestUser, @Param("id") id: string, @Body() dto: UpdateTrainingDto) {
    return this.service.update(user, id, dto);
  }

  @Delete(":id")
  @Roles(Role.SUPER_ADMIN, Role.DIRECTOR, Role.COACH)
  remove(@CurrentUser() user: RequestUser, @Param("id") id: string) {
    return this.service.remove(user, id);
  }
}
