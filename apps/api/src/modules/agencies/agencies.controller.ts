import { Body, Controller, Get, Param, Patch, Post } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { AuthenticatedUser } from "../../common/types/authenticated-user";
import { AgenciesService } from "./agencies.service";

@Controller("agencies")
export class AgenciesController {
  constructor(private readonly agenciesService: AgenciesService) {}

  @Get(":id")
  findOne(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.agenciesService.findById(id, user);
  }

  @Patch(":id")
  update(
    @Param("id") id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { name?: string; logoUrl?: string; billingEmail?: string },
  ) {
    return this.agenciesService.update(id, user, body);
  }

  @Get(":id/members")
  listMembers(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.agenciesService.listMembers(id, user);
  }

  @Post(":id/members/invite")
  inviteMember(
    @Param("id") id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { email: string; role: UserRole },
  ) {
    return this.agenciesService.inviteMember(id, user, body.email, body.role);
  }

  @Patch(":id/members/:memberId")
  updateMember(
    @Param("id") id: string,
    @Param("memberId") memberId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { role?: UserRole; isActive?: boolean },
  ) {
    return this.agenciesService.updateMemberRole(id, user, memberId, body);
  }
}
