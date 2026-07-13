import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { Trip, TripCollaboratorRole, TripStatus, UserRole } from "@prisma/client";
import { CreateTripInput, UpdateTripInput } from "@tourism-planner/shared";
import { PrismaService } from "../../database/prisma.service";
import { AuthenticatedUser } from "../../common/types/authenticated-user";

export interface TripAccess {
  trip: Trip;
  canWrite: boolean;
}

@Injectable()
export class TripsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Central authorization check for every trip-scoped resource (itinerary,
   * budget, transportation, accommodation, participants). Read access:
   * organizer, any collaborator, or an admin of the trip's agency. Write
   * access additionally requires an OWNER/EDITOR collaborator role (or
   * being the organizer/admin).
   */
  async assertAccess(tripId: string, user: AuthenticatedUser, opts: { write?: boolean } = {}): Promise<TripAccess> {
    const trip = await this.prisma.trip.findUnique({
      where: { id: tripId },
      include: { collaborators: true },
    });
    if (!trip) {
      throw new NotFoundException("Trip not found");
    }

    if (user.role === UserRole.SUPER_ADMIN) {
      return { trip, canWrite: true };
    }
    if (trip.organizerId === user.id) {
      return { trip, canWrite: true };
    }
    if (user.agencyId && trip.agencyId === user.agencyId && user.role === UserRole.AGENCY_ADMIN) {
      return { trip, canWrite: true };
    }
    const collaborator = trip.collaborators.find((c) => c.userId === user.id);
    if (collaborator) {
      const canWrite = collaborator.role !== TripCollaboratorRole.VIEWER;
      if (opts.write && !canWrite) {
        throw new ForbiddenException("You have read-only access to this trip");
      }
      return { trip, canWrite };
    }

    throw new ForbiddenException("You do not have access to this trip");
  }

  async create(user: AuthenticatedUser, dto: CreateTripInput) {
    const trip = await this.prisma.trip.create({
      data: {
        agencyId: user.agencyId,
        organizerId: user.id,
        name: dto.name,
        destination: dto.destination,
        country: dto.country,
        startDate: dto.startDate,
        endDate: dto.endDate,
        description: dto.description,
        coverImageUrl: dto.coverImageUrl,
        maxParticipants: dto.maxParticipants,
        baseCurrency: dto.baseCurrency,
      },
    });

    await this.generateDays(trip.id, trip.startDate, trip.endDate);
    return trip;
  }

  private async generateDays(tripId: string, startDate: Date, endDate: Date) {
    const days: { tripId: string; dayNumber: number; date: Date }[] = [];
    const cursor = new Date(startDate);
    let dayNumber = 1;
    while (cursor <= endDate) {
      days.push({ tripId, dayNumber, date: new Date(cursor) });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
      dayNumber += 1;
    }
    await this.prisma.itineraryDay.createMany({ data: days });
  }

  async listForUser(user: AuthenticatedUser, filters: { status?: TripStatus; search?: string }) {
    const accessOr: object[] = [{ organizerId: user.id }, { collaborators: { some: { userId: user.id } } }];
    if (user.agencyId) {
      accessOr.push({ agencyId: user.agencyId });
    }

    const and: object[] = [{ OR: accessOr }];
    if (filters.status) {
      and.push({ status: filters.status });
    }
    if (filters.search) {
      and.push({
        OR: [
          { name: { contains: filters.search, mode: "insensitive" } },
          { destination: { contains: filters.search, mode: "insensitive" } },
        ],
      });
    }

    return this.prisma.trip.findMany({ where: { AND: and }, orderBy: { startDate: "desc" } });
  }

  async findById(tripId: string, user: AuthenticatedUser) {
    const { trip } = await this.assertAccess(tripId, user);
    return trip;
  }

  async update(tripId: string, user: AuthenticatedUser, dto: UpdateTripInput) {
    await this.assertAccess(tripId, user, { write: true });
    return this.prisma.trip.update({ where: { id: tripId }, data: dto });
  }

  async cancel(tripId: string, user: AuthenticatedUser) {
    await this.assertAccess(tripId, user, { write: true });
    return this.prisma.trip.update({ where: { id: tripId }, data: { status: TripStatus.CANCELLED } });
  }

  async duplicate(tripId: string, user: AuthenticatedUser, newStartDate: Date) {
    const { trip } = await this.assertAccess(tripId, user);
    const days = await this.prisma.itineraryDay.findMany({
      where: { tripId },
      include: { items: true },
      orderBy: { dayNumber: "asc" },
    });

    const shiftMs = newStartDate.getTime() - trip.startDate.getTime();
    const newEndDate = new Date(trip.endDate.getTime() + shiftMs);

    const newTrip = await this.prisma.trip.create({
      data: {
        agencyId: user.agencyId,
        organizerId: user.id,
        name: `${trip.name} (Copy)`,
        destination: trip.destination,
        country: trip.country,
        startDate: newStartDate,
        endDate: newEndDate,
        description: trip.description,
        coverImageUrl: trip.coverImageUrl,
        maxParticipants: trip.maxParticipants,
        baseCurrency: trip.baseCurrency,
        status: TripStatus.DRAFT,
      },
    });

    for (const day of days) {
      const newDate = new Date(day.date.getTime() + shiftMs);
      const newDay = await this.prisma.itineraryDay.create({
        data: { tripId: newTrip.id, dayNumber: day.dayNumber, date: newDate, title: day.title, notes: day.notes },
      });
      if (day.items.length > 0) {
        await this.prisma.itineraryItem.createMany({
          data: day.items.map((item) => ({
            tripId: newTrip.id,
            dayId: newDay.id,
            type: item.type,
            budgetCategory: item.budgetCategory,
            title: item.title,
            description: item.description,
            startDateTime: new Date(item.startDateTime.getTime() + shiftMs),
            endDateTime: new Date(item.endDateTime.getTime() + shiftMs),
            location: item.location,
            latitude: item.latitude,
            longitude: item.longitude,
            googleMapsUrl: item.googleMapsUrl,
            estimatedCostMinor: item.estimatedCostMinor,
            currency: item.currency,
            colorTag: item.colorTag,
            sortOrder: item.sortOrder,
            notes: item.notes,
            createdBy: user.id,
          })),
        });
      }
    }

    return newTrip;
  }

  async listCollaborators(tripId: string, user: AuthenticatedUser) {
    await this.assertAccess(tripId, user);
    return this.prisma.tripCollaborator.findMany({
      where: { tripId },
      include: { user: { select: { id: true, email: true, firstName: true, lastName: true, avatarUrl: true } } },
    });
  }

  async addCollaborator(tripId: string, user: AuthenticatedUser, email: string, role: TripCollaboratorRole) {
    await this.assertAccess(tripId, user, { write: true });
    const target = await this.prisma.user.findUnique({ where: { email } });
    if (!target) {
      throw new NotFoundException("No user with this email has registered yet");
    }
    return this.prisma.tripCollaborator.upsert({
      where: { tripId_userId: { tripId, userId: target.id } },
      update: { role },
      create: { tripId, userId: target.id, role },
    });
  }

  async removeCollaborator(tripId: string, user: AuthenticatedUser, collaboratorUserId: string) {
    await this.assertAccess(tripId, user, { write: true });
    await this.prisma.tripCollaborator.delete({
      where: { tripId_userId: { tripId, userId: collaboratorUserId } },
    });
    return { success: true };
  }

  async rotateShareLink(tripId: string, user: AuthenticatedUser) {
    await this.assertAccess(tripId, user, { write: true });
    const shareToken = randomUUID();
    await this.prisma.trip.update({ where: { id: tripId }, data: { shareToken, isPublic: true } });
    return { shareToken };
  }

  async findByShareToken(shareToken: string) {
    const trip = await this.prisma.trip.findFirst({
      where: { shareToken, isPublic: true },
      include: {
        days: { include: { items: { orderBy: { sortOrder: "asc" } } }, orderBy: { dayNumber: "asc" } },
      },
    });
    if (!trip) {
      throw new NotFoundException("This share link is invalid or has been disabled");
    }
    return trip;
  }
}
