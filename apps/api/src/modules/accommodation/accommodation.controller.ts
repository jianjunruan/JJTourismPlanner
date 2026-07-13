import { Body, Controller, Delete, Get, Param, Patch, Post } from "@nestjs/common";
import {
  createAccommodationBookingSchema,
  CreateAccommodationBookingInput,
  createRoomSchema,
  CreateRoomInput,
  updateAccommodationBookingSchema,
  UpdateAccommodationBookingInput,
} from "@tourism-planner/shared";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { AuthenticatedUser } from "../../common/types/authenticated-user";
import { AccommodationService } from "./accommodation.service";

@Controller("trips/:tripId/accommodation")
export class AccommodationController {
  constructor(private readonly accommodationService: AccommodationService) {}

  @Get()
  listBookings(@Param("tripId") tripId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.accommodationService.listBookings(tripId, user);
  }

  @Post()
  createBooking(
    @Param("tripId") tripId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createAccommodationBookingSchema)) dto: CreateAccommodationBookingInput,
  ) {
    return this.accommodationService.createBooking(tripId, user, dto);
  }

  @Patch(":id")
  updateBooking(
    @Param("tripId") tripId: string,
    @Param("id") id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateAccommodationBookingSchema)) dto: UpdateAccommodationBookingInput,
  ) {
    return this.accommodationService.updateBooking(tripId, id, user, dto);
  }

  @Delete(":id")
  deleteBooking(@Param("tripId") tripId: string, @Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.accommodationService.deleteBooking(tripId, id, user);
  }

  @Post(":id/rooms")
  addRoom(
    @Param("tripId") tripId: string,
    @Param("id") id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createRoomSchema)) dto: CreateRoomInput,
  ) {
    return this.accommodationService.addRoom(tripId, id, user, dto);
  }

  @Delete(":id/rooms/:roomId")
  removeRoom(
    @Param("tripId") tripId: string,
    @Param("id") id: string,
    @Param("roomId") roomId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.accommodationService.removeRoom(tripId, id, roomId, user);
  }

  @Post(":id/rooms/:roomId/assignments")
  assignParticipant(
    @Param("tripId") tripId: string,
    @Param("id") id: string,
    @Param("roomId") roomId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { participantId: string },
  ) {
    return this.accommodationService.assignParticipant(tripId, id, roomId, user, body.participantId);
  }

  @Delete(":id/rooms/:roomId/assignments/:participantId")
  unassignParticipant(
    @Param("tripId") tripId: string,
    @Param("id") id: string,
    @Param("roomId") roomId: string,
    @Param("participantId") participantId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.accommodationService.unassignParticipant(tripId, id, roomId, user, participantId);
  }
}
