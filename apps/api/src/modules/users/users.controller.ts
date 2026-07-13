import { Body, Controller, ForbiddenException, Get, Param, Patch } from "@nestjs/common";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { AuthenticatedUser } from "../../common/types/authenticated-user";
import { UsersService } from "./users.service";

@Controller("users")
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get(":id")
  findOne(@Param("id") id: string, @CurrentUser() currentUser: AuthenticatedUser) {
    if (currentUser.id !== id && currentUser.role !== "SUPER_ADMIN" && currentUser.role !== "AGENCY_ADMIN") {
      throw new ForbiddenException("You can only view your own profile");
    }
    return this.usersService.findPublicProfileById(id);
  }

  @Patch(":id")
  update(
    @Param("id") id: string,
    @CurrentUser() currentUser: AuthenticatedUser,
    @Body() body: { firstName?: string; lastName?: string; phone?: string; avatarUrl?: string },
  ) {
    if (currentUser.id !== id) {
      throw new ForbiddenException("You can only update your own profile");
    }
    return this.usersService.updateProfile(id, body);
  }
}
