import { Body, Controller, Delete, Get, Param, Patch, Post } from "@nestjs/common";
import {
  createTransportationBookingSchema,
  CreateTransportationBookingInput,
  createVehicleSchema,
  CreateVehicleInput,
  updateTransportationBookingSchema,
  UpdateTransportationBookingInput,
} from "@tourism-planner/shared";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { AuthenticatedUser } from "../../common/types/authenticated-user";
import { TransportationService } from "./transportation.service";

@Controller("trips/:tripId")
export class TransportationController {
  constructor(private readonly transportationService: TransportationService) {}

  @Get("transportation")
  listBookings(@Param("tripId") tripId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.transportationService.listBookings(tripId, user);
  }

  @Post("transportation")
  createBooking(
    @Param("tripId") tripId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createTransportationBookingSchema)) dto: CreateTransportationBookingInput,
  ) {
    return this.transportationService.createBooking(tripId, user, dto);
  }

  @Patch("transportation/:id")
  updateBooking(
    @Param("tripId") tripId: string,
    @Param("id") id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateTransportationBookingSchema)) dto: UpdateTransportationBookingInput,
  ) {
    return this.transportationService.updateBooking(tripId, id, user, dto);
  }

  @Delete("transportation/:id")
  deleteBooking(@Param("tripId") tripId: string, @Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.transportationService.deleteBooking(tripId, id, user);
  }

  @Get("vehicles")
  listVehicles(@Param("tripId") tripId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.transportationService.listVehicles(tripId, user);
  }

  @Post("vehicles")
  createVehicle(
    @Param("tripId") tripId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createVehicleSchema)) dto: CreateVehicleInput,
  ) {
    return this.transportationService.createVehicle(tripId, user, dto);
  }

  @Delete("vehicles/:id")
  deleteVehicle(@Param("tripId") tripId: string, @Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.transportationService.deleteVehicle(tripId, id, user);
  }

  @Post("vehicles/:id/assignments")
  assignRider(
    @Param("tripId") tripId: string,
    @Param("id") id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { participantId: string; seatNumber?: string },
  ) {
    return this.transportationService.assignRider(tripId, id, user, body.participantId, body.seatNumber);
  }

  @Delete("vehicles/:id/assignments/:participantId")
  unassignRider(
    @Param("tripId") tripId: string,
    @Param("id") id: string,
    @Param("participantId") participantId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.transportationService.unassignRider(tripId, id, user, participantId);
  }
}
