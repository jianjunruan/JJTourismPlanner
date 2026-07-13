import { Injectable, NotFoundException } from "@nestjs/common";
import {
  CreateTransportationBookingInput,
  CreateVehicleInput,
  UpdateTransportationBookingInput,
} from "@tourism-planner/shared";
import { PrismaService } from "../../database/prisma.service";
import { AuthenticatedUser } from "../../common/types/authenticated-user";
import { TripsService } from "../trips/trips.service";
import { ParticipantsService } from "../participants/participants.service";

@Injectable()
export class TransportationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tripsService: TripsService,
    private readonly participantsService: ParticipantsService,
  ) {}

  // --- Bookings ---

  async listBookings(tripId: string, user: AuthenticatedUser) {
    await this.tripsService.assertAccess(tripId, user);
    return this.prisma.transportationBooking.findMany({
      where: { tripId },
      include: { vehicle: true },
      orderBy: { departureDateTime: "asc" },
    });
  }

  async createBooking(tripId: string, user: AuthenticatedUser, dto: CreateTransportationBookingInput) {
    await this.tripsService.assertAccess(tripId, user, { write: true });
    if (dto.vehicleId) {
      await this.assertVehicleBelongsToTrip(tripId, dto.vehicleId);
    }
    return this.prisma.transportationBooking.create({ data: { tripId, ...dto } });
  }

  async updateBooking(tripId: string, bookingId: string, user: AuthenticatedUser, dto: UpdateTransportationBookingInput) {
    await this.tripsService.assertAccess(tripId, user, { write: true });
    await this.assertBookingBelongsToTrip(tripId, bookingId);
    if (dto.vehicleId) {
      await this.assertVehicleBelongsToTrip(tripId, dto.vehicleId);
    }
    return this.prisma.transportationBooking.update({ where: { id: bookingId }, data: dto });
  }

  async deleteBooking(tripId: string, bookingId: string, user: AuthenticatedUser) {
    await this.tripsService.assertAccess(tripId, user, { write: true });
    await this.assertBookingBelongsToTrip(tripId, bookingId);
    await this.prisma.transportationBooking.delete({ where: { id: bookingId } });
    return { success: true };
  }

  // --- Vehicles ---

  async listVehicles(tripId: string, user: AuthenticatedUser) {
    await this.tripsService.assertAccess(tripId, user);
    return this.prisma.vehicle.findMany({
      where: { tripId },
      include: { driverParticipant: true, assignedRiders: { include: { participant: true } } },
      orderBy: { createdAt: "asc" },
    });
  }

  async createVehicle(tripId: string, user: AuthenticatedUser, dto: CreateVehicleInput) {
    await this.tripsService.assertAccess(tripId, user, { write: true });
    if (dto.driverParticipantId) {
      await this.participantsService.assertBelongsToTrip(tripId, dto.driverParticipantId);
    }
    return this.prisma.vehicle.create({ data: { tripId, ...dto } });
  }

  async deleteVehicle(tripId: string, vehicleId: string, user: AuthenticatedUser) {
    await this.tripsService.assertAccess(tripId, user, { write: true });
    await this.assertVehicleBelongsToTrip(tripId, vehicleId);
    await this.prisma.vehicle.delete({ where: { id: vehicleId } });
    return { success: true };
  }

  async assignRider(tripId: string, vehicleId: string, user: AuthenticatedUser, participantId: string, seatNumber?: string) {
    await this.tripsService.assertAccess(tripId, user, { write: true });
    await this.assertVehicleBelongsToTrip(tripId, vehicleId);
    await this.participantsService.assertBelongsToTrip(tripId, participantId);
    return this.prisma.vehicleAssignment.upsert({
      where: { vehicleId_participantId: { vehicleId, participantId } },
      update: { seatNumber },
      create: { vehicleId, participantId, seatNumber },
    });
  }

  async unassignRider(tripId: string, vehicleId: string, user: AuthenticatedUser, participantId: string) {
    await this.tripsService.assertAccess(tripId, user, { write: true });
    await this.assertVehicleBelongsToTrip(tripId, vehicleId);
    await this.prisma.vehicleAssignment.delete({ where: { vehicleId_participantId: { vehicleId, participantId } } });
    return { success: true };
  }

  private async assertBookingBelongsToTrip(tripId: string, bookingId: string) {
    const booking = await this.prisma.transportationBooking.findFirst({ where: { id: bookingId, tripId } });
    if (!booking) throw new NotFoundException("Transportation booking not found on this trip");
    return booking;
  }

  private async assertVehicleBelongsToTrip(tripId: string, vehicleId: string) {
    const vehicle = await this.prisma.vehicle.findFirst({ where: { id: vehicleId, tripId } });
    if (!vehicle) throw new NotFoundException("Vehicle not found on this trip");
    return vehicle;
  }
}
