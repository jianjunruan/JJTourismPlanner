import { Injectable, NotFoundException } from "@nestjs/common";
import {
  CreateAccommodationBookingInput,
  CreateRoomInput,
  UpdateAccommodationBookingInput,
} from "@tourism-planner/shared";
import { PrismaService } from "../../database/prisma.service";
import { AuthenticatedUser } from "../../common/types/authenticated-user";
import { TripsService } from "../trips/trips.service";
import { ParticipantsService } from "../participants/participants.service";

@Injectable()
export class AccommodationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tripsService: TripsService,
    private readonly participantsService: ParticipantsService,
  ) {}

  // --- Bookings ---

  async listBookings(tripId: string, user: AuthenticatedUser) {
    await this.tripsService.assertAccess(tripId, user);
    return this.prisma.accommodationBooking.findMany({
      where: { tripId },
      include: { rooms: { include: { assignments: { include: { participant: true } } } } },
      orderBy: { checkInDate: "asc" },
    });
  }

  async createBooking(tripId: string, user: AuthenticatedUser, dto: CreateAccommodationBookingInput) {
    await this.tripsService.assertAccess(tripId, user, { write: true });
    return this.prisma.accommodationBooking.create({ data: { tripId, ...dto } });
  }

  async updateBooking(tripId: string, bookingId: string, user: AuthenticatedUser, dto: UpdateAccommodationBookingInput) {
    await this.tripsService.assertAccess(tripId, user, { write: true });
    await this.assertBookingBelongsToTrip(tripId, bookingId);
    return this.prisma.accommodationBooking.update({ where: { id: bookingId }, data: dto });
  }

  async deleteBooking(tripId: string, bookingId: string, user: AuthenticatedUser) {
    await this.tripsService.assertAccess(tripId, user, { write: true });
    await this.assertBookingBelongsToTrip(tripId, bookingId);
    await this.prisma.accommodationBooking.delete({ where: { id: bookingId } });
    return { success: true };
  }

  // --- Rooms ---

  async addRoom(tripId: string, bookingId: string, user: AuthenticatedUser, dto: CreateRoomInput) {
    await this.tripsService.assertAccess(tripId, user, { write: true });
    await this.assertBookingBelongsToTrip(tripId, bookingId);
    return this.prisma.room.create({ data: { accommodationBookingId: bookingId, ...dto } });
  }

  async removeRoom(tripId: string, bookingId: string, roomId: string, user: AuthenticatedUser) {
    await this.tripsService.assertAccess(tripId, user, { write: true });
    await this.assertRoomBelongsToBooking(tripId, bookingId, roomId);
    await this.prisma.room.delete({ where: { id: roomId } });
    return { success: true };
  }

  async assignParticipant(tripId: string, bookingId: string, roomId: string, user: AuthenticatedUser, participantId: string) {
    await this.tripsService.assertAccess(tripId, user, { write: true });
    await this.assertRoomBelongsToBooking(tripId, bookingId, roomId);
    await this.participantsService.assertBelongsToTrip(tripId, participantId);
    return this.prisma.roomAssignment.upsert({
      where: { roomId_participantId: { roomId, participantId } },
      update: {},
      create: { roomId, participantId },
    });
  }

  async unassignParticipant(tripId: string, bookingId: string, roomId: string, user: AuthenticatedUser, participantId: string) {
    await this.tripsService.assertAccess(tripId, user, { write: true });
    await this.assertRoomBelongsToBooking(tripId, bookingId, roomId);
    await this.prisma.roomAssignment.delete({ where: { roomId_participantId: { roomId, participantId } } });
    return { success: true };
  }

  private async assertBookingBelongsToTrip(tripId: string, bookingId: string) {
    const booking = await this.prisma.accommodationBooking.findFirst({ where: { id: bookingId, tripId } });
    if (!booking) throw new NotFoundException("Accommodation booking not found on this trip");
    return booking;
  }

  private async assertRoomBelongsToBooking(tripId: string, bookingId: string, roomId: string) {
    await this.assertBookingBelongsToTrip(tripId, bookingId);
    const room = await this.prisma.room.findFirst({ where: { id: roomId, accommodationBookingId: bookingId } });
    if (!room) throw new NotFoundException("Room not found on this accommodation booking");
    return room;
  }
}
