import { Injectable } from "@nestjs/common";
import { BudgetCategory, ParticipantStatus } from "@prisma/client";
import { UpdateBudgetInput } from "@tourism-planner/shared";
import { PrismaService } from "../../database/prisma.service";
import { AuthenticatedUser } from "../../common/types/authenticated-user";
import { TripsService } from "../trips/trips.service";
import { toJsonSafeNumber } from "../../common/utils/money";

const ALL_CATEGORIES = Object.values(BudgetCategory);

@Injectable()
export class BudgetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tripsService: TripsService,
  ) {}

  async getSummary(tripId: string, user: AuthenticatedUser) {
    const { trip } = await this.tripsService.assertAccess(tripId, user);

    const byCategory = new Map<BudgetCategory, { estimatedMinor: number; actualMinor: number }>(
      ALL_CATEGORIES.map((c) => [c, { estimatedMinor: 0, actualMinor: 0 }]),
    );

    const itemTotals = await this.prisma.itineraryItem.groupBy({
      by: ["budgetCategory"],
      where: { tripId },
      _sum: { estimatedCostMinor: true, actualCostMinor: true },
    });
    for (const row of itemTotals) {
      const bucket = byCategory.get(row.budgetCategory)!;
      bucket.estimatedMinor += toJsonSafeNumber(row._sum.estimatedCostMinor);
      // Itinerary items without a recorded actual cost yet haven't been paid
      // for — they don't count as spent, so unlike bookings (below) we don't
      // fall back to the estimate here.
      bucket.actualMinor += toJsonSafeNumber(row._sum.actualCostMinor);
    }

    // A transportation/accommodation booking's category is implied by which
    // table it lives in — no separate category column needed, unlike
    // ItineraryItem which can represent several budget categories.
    const transportTotal = await this.prisma.transportationBooking.aggregate({
      where: { tripId },
      _sum: { costMinor: true },
    });
    const transportSum = toJsonSafeNumber(transportTotal._sum.costMinor);
    const transportBucket = byCategory.get(BudgetCategory.TRANSPORTATION)!;
    transportBucket.estimatedMinor += transportSum;
    transportBucket.actualMinor += transportSum;

    const accommodationTotal = await this.prisma.accommodationBooking.aggregate({
      where: { tripId },
      _sum: { costMinor: true },
    });
    const accommodationSum = toJsonSafeNumber(accommodationTotal._sum.costMinor);
    const accommodationBucket = byCategory.get(BudgetCategory.ACCOMMODATION)!;
    accommodationBucket.estimatedMinor += accommodationSum;
    accommodationBucket.actualMinor += accommodationSum;

    let estimatedTotalMinor = 0;
    let actualTotalMinor = 0;
    for (const bucket of byCategory.values()) {
      estimatedTotalMinor += bucket.estimatedMinor;
      actualTotalMinor += bucket.actualMinor;
    }

    const participantCount = await this.prisma.tripParticipant.count({
      where: { tripId, status: { notIn: [ParticipantStatus.DECLINED, ParticipantStatus.CANCELLED] } },
    });
    const divisor = participantCount || 1;

    const totalBudgetMinor = toJsonSafeNumber(trip.totalBudgetMinor);

    return {
      baseCurrency: trip.baseCurrency,
      totalBudgetMinor,
      estimatedTotalMinor,
      actualTotalMinor,
      remainingMinor: totalBudgetMinor - actualTotalMinor,
      perPersonEstimatedMinor: Math.round(estimatedTotalMinor / divisor),
      byCategory: ALL_CATEGORIES.map((category) => ({ category, ...byCategory.get(category)! })),
    };
  }

  async getLines(tripId: string, user: AuthenticatedUser) {
    await this.tripsService.assertAccess(tripId, user);

    const [items, transport, accommodation] = await Promise.all([
      this.prisma.itineraryItem.findMany({ where: { tripId }, orderBy: { startDateTime: "asc" } }),
      this.prisma.transportationBooking.findMany({ where: { tripId }, orderBy: { departureDateTime: "asc" } }),
      this.prisma.accommodationBooking.findMany({ where: { tripId }, orderBy: { checkInDate: "asc" } }),
    ]);

    return [
      ...items.map((i) => ({
        id: i.id,
        source: "ITINERARY" as const,
        title: i.title,
        category: i.budgetCategory,
        estimatedMinor: toJsonSafeNumber(i.estimatedCostMinor),
        actualMinor: i.actualCostMinor !== null ? toJsonSafeNumber(i.actualCostMinor) : null,
        currency: i.currency,
        date: i.startDateTime,
        status: i.status,
      })),
      ...transport.map((t) => ({
        id: t.id,
        source: "TRANSPORTATION" as const,
        title: `${t.mode} — ${t.pickupLocation} to ${t.dropoffLocation}`,
        category: BudgetCategory.TRANSPORTATION,
        estimatedMinor: toJsonSafeNumber(t.costMinor),
        actualMinor: toJsonSafeNumber(t.costMinor),
        currency: t.currency,
        date: t.departureDateTime,
        status: null,
      })),
      ...accommodation.map((a) => ({
        id: a.id,
        source: "ACCOMMODATION" as const,
        title: a.name,
        category: BudgetCategory.ACCOMMODATION,
        estimatedMinor: toJsonSafeNumber(a.costMinor),
        actualMinor: toJsonSafeNumber(a.costMinor),
        currency: a.currency,
        date: a.checkInDate,
        status: null,
      })),
    ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }

  async updateBudget(tripId: string, user: AuthenticatedUser, dto: UpdateBudgetInput) {
    await this.tripsService.assertAccess(tripId, user, { write: true });
    return this.prisma.trip.update({ where: { id: tripId }, data: dto });
  }
}
