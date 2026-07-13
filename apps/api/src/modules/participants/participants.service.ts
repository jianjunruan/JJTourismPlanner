import { Injectable, NotFoundException } from "@nestjs/common";
import { ParticipantStatus } from "@prisma/client";
import { BulkInviteParticipantsInput, CreateParticipantInput, UpdateParticipantInput } from "@tourism-planner/shared";
import { PrismaService } from "../../database/prisma.service";
import { AuthenticatedUser } from "../../common/types/authenticated-user";
import { TripsService } from "../trips/trips.service";

@Injectable()
export class ParticipantsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tripsService: TripsService,
  ) {}

  async list(tripId: string, user: AuthenticatedUser, status?: ParticipantStatus) {
    await this.tripsService.assertAccess(tripId, user);
    return this.prisma.tripParticipant.findMany({
      where: { tripId, ...(status ? { status } : {}) },
      include: { user: { select: { id: true, email: true, firstName: true, lastName: true, avatarUrl: true } } },
      orderBy: { createdAt: "asc" },
    });
  }

  async create(tripId: string, user: AuthenticatedUser, dto: CreateParticipantInput) {
    await this.tripsService.assertAccess(tripId, user, { write: true });
    return this.prisma.tripParticipant.create({
      data: {
        tripId,
        userId: dto.userId,
        guestName: dto.guestName,
        guestEmail: dto.guestEmail,
        guestPhone: dto.guestPhone,
        isGroupLeader: dto.isGroupLeader,
        isDriver: dto.isDriver,
        driverLicenseNumber: dto.driverLicenseNumber,
        emergencyContactName: dto.emergencyContactName,
        emergencyContactPhone: dto.emergencyContactPhone,
        dietaryNotes: dto.dietaryNotes,
      },
    });
  }

  async bulkInvite(tripId: string, user: AuthenticatedUser, dto: BulkInviteParticipantsInput) {
    await this.tripsService.assertAccess(tripId, user, { write: true });
    await this.prisma.tripParticipant.createMany({
      data: dto.participants.map((p) => ({
        tripId,
        guestName: p.guestName,
        guestEmail: p.guestEmail,
        guestPhone: p.guestPhone,
      })),
    });
    // Phase 6: dispatch actual invite emails via the worker queue once a
    // transactional email provider is wired up — see docs/06-roadmap-mvp-future-saas.md.
    return this.prisma.tripParticipant.findMany({ where: { tripId }, orderBy: { createdAt: "desc" }, take: dto.participants.length });
  }

  async update(tripId: string, participantId: string, user: AuthenticatedUser, dto: UpdateParticipantInput) {
    await this.tripsService.assertAccess(tripId, user, { write: true });
    await this.assertBelongsToTrip(tripId, participantId);
    return this.prisma.tripParticipant.update({ where: { id: participantId }, data: dto });
  }

  async checkIn(tripId: string, participantId: string, user: AuthenticatedUser) {
    await this.tripsService.assertAccess(tripId, user, { write: true });
    await this.assertBelongsToTrip(tripId, participantId);
    return this.prisma.tripParticipant.update({
      where: { id: participantId },
      data: { status: ParticipantStatus.CHECKED_IN, checkedInAt: new Date() },
    });
  }

  async checkOut(tripId: string, participantId: string, user: AuthenticatedUser) {
    await this.tripsService.assertAccess(tripId, user, { write: true });
    await this.assertBelongsToTrip(tripId, participantId);
    return this.prisma.tripParticipant.update({
      where: { id: participantId },
      data: { status: ParticipantStatus.CHECKED_OUT, checkedOutAt: new Date() },
    });
  }

  async remove(tripId: string, participantId: string, user: AuthenticatedUser) {
    await this.tripsService.assertAccess(tripId, user, { write: true });
    await this.assertBelongsToTrip(tripId, participantId);
    await this.prisma.tripParticipant.delete({ where: { id: participantId } });
    return { success: true };
  }

  async assertBelongsToTrip(tripId: string, participantId: string) {
    const participant = await this.prisma.tripParticipant.findFirst({ where: { id: participantId, tripId } });
    if (!participant) {
      throw new NotFoundException("Participant not found on this trip");
    }
    return participant;
  }
}
