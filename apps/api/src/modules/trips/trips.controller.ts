import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { TripCollaboratorRole, TripStatus } from "@prisma/client";
import { createTripSchema, CreateTripInput, updateTripSchema, UpdateTripInput } from "@tourism-planner/shared";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Public } from "../../common/decorators/public.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { AuthenticatedUser } from "../../common/types/authenticated-user";
import { TripsService } from "./trips.service";

@Controller()
export class TripsController {
  constructor(private readonly tripsService: TripsService) {}

  @Get("trips")
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query("status") status?: TripStatus,
    @Query("search") search?: string,
  ) {
    return this.tripsService.listForUser(user, { status, search });
  }

  @Post("trips")
  create(@CurrentUser() user: AuthenticatedUser, @Body(new ZodValidationPipe(createTripSchema)) dto: CreateTripInput) {
    return this.tripsService.create(user, dto);
  }

  @Get("trips/:id")
  findOne(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.tripsService.findById(id, user);
  }

  @Patch("trips/:id")
  update(
    @Param("id") id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateTripSchema)) dto: UpdateTripInput,
  ) {
    return this.tripsService.update(id, user, dto);
  }

  @Delete("trips/:id")
  cancel(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.tripsService.cancel(id, user);
  }

  @Post("trips/:id/duplicate")
  duplicate(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser, @Body("newStartDate") newStartDate: string) {
    return this.tripsService.duplicate(id, user, new Date(newStartDate));
  }

  @Get("trips/:id/collaborators")
  listCollaborators(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.tripsService.listCollaborators(id, user);
  }

  @Post("trips/:id/collaborators")
  addCollaborator(
    @Param("id") id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { email: string; role?: TripCollaboratorRole },
  ) {
    return this.tripsService.addCollaborator(id, user, body.email, body.role ?? TripCollaboratorRole.EDITOR);
  }

  @Delete("trips/:id/collaborators/:userId")
  removeCollaborator(@Param("id") id: string, @Param("userId") userId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.tripsService.removeCollaborator(id, user, userId);
  }

  @Post("trips/:id/share-link")
  rotateShareLink(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.tripsService.rotateShareLink(id, user);
  }

  @Public()
  @Get("public/trips/:shareToken")
  findByShareToken(@Param("shareToken") shareToken: string) {
    return this.tripsService.findByShareToken(shareToken);
  }
}
