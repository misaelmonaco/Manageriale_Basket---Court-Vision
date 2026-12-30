import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { Role } from "@prisma/client";
import { CurrentUser } from "../../shared/auth/current-user.decorator";
import { RequestUser } from "../../shared/auth/request-user.type";
import { PageQueryDto } from "../../shared/pagination/page-query.dto";
import { Roles } from "../../shared/rbac/roles.decorator";
import { AddParentDto } from "./dto/add-parent.dto";
import { CreatePlayerDto } from "./dto/create-player.dto";
import { UpdatePlayerDto } from "./dto/update-player.dto";
import { PlayersService } from "./players.service";

@ApiTags("Players")
@ApiBearerAuth()
@Controller("players")
export class PlayersController {
  constructor(private readonly service: PlayersService) {}

  @Get()
  @Roles(Role.SUPER_ADMIN, Role.DIRECTOR, Role.COACH, Role.PLAYER, Role.PARENT)
  findAll(@CurrentUser() user: RequestUser, @Query() query: PageQueryDto) {
    return this.service.findAll(user, query);
  }

  // Declared before ":id", which would otherwise capture "parents".
  @Get("parents")
  @Roles(Role.SUPER_ADMIN, Role.DIRECTOR)
  findParents(@CurrentUser() user: RequestUser) {
    return this.service.findParents(user);
  }

  @Post(":id/parents")
  @Roles(Role.SUPER_ADMIN, Role.DIRECTOR)
  addParent(@CurrentUser() user: RequestUser, @Param("id") id: string, @Body() dto: AddParentDto) {
    return this.service.addParent(user, id, dto);
  }

  @Delete(":id/parents/:parentId")
  @Roles(Role.SUPER_ADMIN, Role.DIRECTOR)
  removeParent(@CurrentUser() user: RequestUser, @Param("id") id: string, @Param("parentId") parentId: string) {
    return this.service.removeParent(user, id, parentId);
  }

  @Get(":id")
  @Roles(Role.SUPER_ADMIN, Role.DIRECTOR, Role.COACH, Role.PLAYER, Role.PARENT)
  findOne(@CurrentUser() user: RequestUser, @Param("id") id: string) {
    return this.service.findOne(user, id);
  }

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.DIRECTOR)
  create(@CurrentUser() user: RequestUser, @Body() dto: CreatePlayerDto) {
    return this.service.create(user, dto);
  }

  @Patch(":id")
  @Roles(Role.SUPER_ADMIN, Role.DIRECTOR, Role.COACH)
  update(@CurrentUser() user: RequestUser, @Param("id") id: string, @Body() dto: UpdatePlayerDto) {
    return this.service.update(user, id, dto);
  }

  @Delete(":id")
  @Roles(Role.SUPER_ADMIN, Role.DIRECTOR)
  remove(@CurrentUser() user: RequestUser, @Param("id") id: string) {
    return this.service.remove(user, id);
  }
}
