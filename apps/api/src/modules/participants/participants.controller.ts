import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ParticipantStatus } from "@prisma/client";
import {
  bulkInviteParticipantsSchema,
  BulkInviteParticipantsInput,
  createParticipantSchema,
  CreateParticipantInput,
  updateParticipantSchema,
  UpdateParticipantInput,
} from "@tourism-planner/shared";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { AuthenticatedUser } from "../../common/types/authenticated-user";
import { ParticipantsService } from "./participants.service";

@Controller("trips/:tripId/participants")
export class ParticipantsController {
  constructor(private readonly participantsService: ParticipantsService) {}

  @Get()
  list(@Param("tripId") tripId: string, @CurrentUser() user: AuthenticatedUser, @Query("status") status?: ParticipantStatus) {
    return this.participantsService.list(tripId, user, status);
  }

  @Post()
  create(
    @Param("tripId") tripId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createParticipantSchema)) dto: CreateParticipantInput,
  ) {
    return this.participantsService.create(tripId, user, dto);
  }

  @Post("bulk-invite")
  bulkInvite(
    @Param("tripId") tripId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(bulkInviteParticipantsSchema)) dto: BulkInviteParticipantsInput,
  ) {
    return this.participantsService.bulkInvite(tripId, user, dto);
  }

  @Patch(":id")
  update(
    @Param("tripId") tripId: string,
    @Param("id") id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateParticipantSchema)) dto: UpdateParticipantInput,
  ) {
    return this.participantsService.update(tripId, id, user, dto);
  }

  @Post(":id/check-in")
  checkIn(@Param("tripId") tripId: string, @Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.participantsService.checkIn(tripId, id, user);
  }

  @Post(":id/check-out")
  checkOut(@Param("tripId") tripId: string, @Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.participantsService.checkOut(tripId, id, user);
  }

  @Delete(":id")
  remove(@Param("tripId") tripId: string, @Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.participantsService.remove(tripId, id, user);
  }
}
