import { Injectable, NotFoundException } from "@nestjs/common";
import {
  CreateItineraryItemInput,
  ReorderItineraryItemsInput,
  UpdateItineraryItemInput,
} from "@tourism-planner/shared";
import { PrismaService } from "../../database/prisma.service";
import { AuthenticatedUser } from "../../common/types/authenticated-user";
import { TripsService } from "../trips/trips.service";

@Injectable()
export class ItineraryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tripsService: TripsService,
  ) {}

  async getFullItinerary(tripId: string, user: AuthenticatedUser) {
    await this.tripsService.assertAccess(tripId, user);
    return this.prisma.itineraryDay.findMany({
      where: { tripId },
      include: { items: { orderBy: [{ startDateTime: "asc" }, { sortOrder: "asc" }] } },
      orderBy: { dayNumber: "asc" },
    });
  }

  async listDays(tripId: string, user: AuthenticatedUser) {
    await this.tripsService.assertAccess(tripId, user);
    return this.prisma.itineraryDay.findMany({ where: { tripId }, orderBy: { dayNumber: "asc" } });
  }

  async updateDay(tripId: string, dayId: string, user: AuthenticatedUser, data: { title?: string; notes?: string }) {
    await this.tripsService.assertAccess(tripId, user, { write: true });
    await this.assertDayBelongsToTrip(tripId, dayId);
    return this.prisma.itineraryDay.update({ where: { id: dayId }, data });
  }

  async createItem(tripId: string, user: AuthenticatedUser, dto: CreateItineraryItemInput) {
    await this.tripsService.assertAccess(tripId, user, { write: true });
    await this.assertDayBelongsToTrip(tripId, dto.dayId);

    const maxSortOrder = await this.prisma.itineraryItem.aggregate({
      where: { dayId: dto.dayId },
      _max: { sortOrder: true },
    });

    return this.prisma.itineraryItem.create({
      data: {
        tripId,
        dayId: dto.dayId,
        type: dto.type,
        budgetCategory: dto.budgetCategory,
        title: dto.title,
        description: dto.description,
        startDateTime: dto.startDateTime,
        endDateTime: dto.endDateTime,
        status: dto.status,
        location: dto.location,
        latitude: dto.latitude,
        longitude: dto.longitude,
        googleMapsUrl: dto.googleMapsUrl,
        estimatedCostMinor: dto.estimatedCostMinor,
        actualCostMinor: dto.actualCostMinor,
        currency: dto.currency,
        colorTag: dto.colorTag,
        notes: dto.notes,
        sortOrder: (maxSortOrder._max.sortOrder ?? -1) + 1,
        createdBy: user.id,
      },
    });
  }

  async updateItem(tripId: string, itemId: string, user: AuthenticatedUser, dto: UpdateItineraryItemInput) {
    await this.tripsService.assertAccess(tripId, user, { write: true });
    await this.assertItemBelongsToTrip(tripId, itemId);
    if (dto.dayId) {
      await this.assertDayBelongsToTrip(tripId, dto.dayId);
    }
    return this.prisma.itineraryItem.update({ where: { id: itemId }, data: dto });
  }

  async duplicateItem(tripId: string, itemId: string, user: AuthenticatedUser, targetDayId?: string) {
    await this.tripsService.assertAccess(tripId, user, { write: true });
    const item = await this.assertItemBelongsToTrip(tripId, itemId);
    const dayId = targetDayId ?? item.dayId;
    if (targetDayId) {
      await this.assertDayBelongsToTrip(tripId, targetDayId);
    }
    const maxSortOrder = await this.prisma.itineraryItem.aggregate({
      where: { dayId },
      _max: { sortOrder: true },
    });

    return this.prisma.itineraryItem.create({
      data: {
        tripId,
        dayId,
        type: item.type,
        budgetCategory: item.budgetCategory,
        title: `${item.title} (Copy)`,
        description: item.description,
        startDateTime: item.startDateTime,
        endDateTime: item.endDateTime,
        status: item.status,
        location: item.location,
        latitude: item.latitude,
        longitude: item.longitude,
        googleMapsUrl: item.googleMapsUrl,
        estimatedCostMinor: item.estimatedCostMinor,
        currency: item.currency,
        colorTag: item.colorTag,
        notes: item.notes,
        sortOrder: (maxSortOrder._max.sortOrder ?? -1) + 1,
        createdBy: user.id,
      },
    });
  }

  async reorderItems(tripId: string, user: AuthenticatedUser, dto: ReorderItineraryItemsInput) {
    await this.tripsService.assertAccess(tripId, user, { write: true });
    await Promise.all(
      dto.moves.map((move) => this.assertDayBelongsToTrip(tripId, move.dayId).then(() => this.assertItemBelongsToTrip(tripId, move.itemId))),
    );

    await this.prisma.$transaction(
      dto.moves.map((move) =>
        this.prisma.itineraryItem.update({
          where: { id: move.itemId },
          data: { dayId: move.dayId, sortOrder: move.sortOrder },
        }),
      ),
    );

    return { success: true };
  }

  async deleteItem(tripId: string, itemId: string, user: AuthenticatedUser) {
    await this.tripsService.assertAccess(tripId, user, { write: true });
    await this.assertItemBelongsToTrip(tripId, itemId);
    await this.prisma.itineraryItem.delete({ where: { id: itemId } });
    return { success: true };
  }

  private async assertDayBelongsToTrip(tripId: string, dayId: string) {
    const day = await this.prisma.itineraryDay.findFirst({ where: { id: dayId, tripId } });
    if (!day) {
      throw new NotFoundException("Itinerary day not found on this trip");
    }
    return day;
  }

  private async assertItemBelongsToTrip(tripId: string, itemId: string) {
    const item = await this.prisma.itineraryItem.findFirst({ where: { id: itemId, tripId } });
    if (!item) {
      throw new NotFoundException("Itinerary item not found on this trip");
    }
    return item;
  }
}
