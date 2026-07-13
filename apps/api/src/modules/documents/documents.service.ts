import { Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { DocumentType } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { StorageService } from "../../storage/storage.service";
import { AuthenticatedUser } from "../../common/types/authenticated-user";
import { TripsService } from "../trips/trips.service";
import { BudgetService } from "../budget/budget.service";
import { renderPdfBuffer } from "./templates/pdf-renderer";
import { buildItineraryPdf } from "./templates/itinerary-pdf";
import { buildParticipantListPdf } from "./templates/participant-list-pdf";
import { buildBudgetReportPdf } from "./templates/budget-report-pdf";
import { buildTripSummaryPdf } from "./templates/trip-summary-pdf";
import { toJsonSafeNumber } from "../../common/utils/money";

@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tripsService: TripsService,
    private readonly budgetService: BudgetService,
    private readonly storage: StorageService,
  ) {}

  async list(tripId: string, user: AuthenticatedUser) {
    await this.tripsService.assertAccess(tripId, user);
    return this.prisma.document.findMany({ where: { tripId }, orderBy: { createdAt: "desc" } });
  }

  /**
   * Generates synchronously — trip-scale PDF rendering with pdfkit takes
   * well under a second, so the added complexity of a queued job (and a
   * pending/failed status the current Document model doesn't have columns
   * for) isn't earning its keep yet. Move this to the BullMQ worker
   * (already wired for the AI planner) if generation time or volume grows.
   */
  async generate(tripId: string, user: AuthenticatedUser, type: DocumentType) {
    await this.tripsService.assertAccess(tripId, user);
    const trip = await this.prisma.trip.findUniqueOrThrow({ where: { id: tripId } });

    let buffer: Buffer;
    switch (type) {
      case DocumentType.ITINERARY_PDF: {
        const days = await this.prisma.itineraryDay.findMany({
          where: { tripId },
          include: { items: { orderBy: { startDateTime: "asc" } } },
          orderBy: { dayNumber: "asc" },
        });
        buffer = await renderPdfBuffer((doc) => buildItineraryPdf(doc, trip, days));
        break;
      }
      case DocumentType.PARTICIPANT_LIST: {
        const participants = await this.prisma.tripParticipant.findMany({
          where: { tripId },
          include: { user: { select: { firstName: true, lastName: true, email: true } } },
          orderBy: { createdAt: "asc" },
        });
        buffer = await renderPdfBuffer((doc) => buildParticipantListPdf(doc, trip, participants));
        break;
      }
      case DocumentType.BUDGET_REPORT: {
        const [summary, lines] = await Promise.all([
          this.budgetService.getSummary(tripId, user),
          this.budgetService.getLines(tripId, user),
        ]);
        buffer = await renderPdfBuffer((doc) => buildBudgetReportPdf(doc, trip, summary, lines));
        break;
      }
      case DocumentType.TRIP_SUMMARY: {
        const [dayCount, itemCount, participantCount, confirmedParticipantCount, summary] = await Promise.all([
          this.prisma.itineraryDay.count({ where: { tripId } }),
          this.prisma.itineraryItem.count({ where: { tripId } }),
          this.prisma.tripParticipant.count({ where: { tripId } }),
          this.prisma.tripParticipant.count({ where: { tripId, status: "CONFIRMED" } }),
          this.budgetService.getSummary(tripId, user),
        ]);
        buffer = await renderPdfBuffer((doc) =>
          buildTripSummaryPdf(doc, trip, {
            dayCount,
            itemCount,
            participantCount,
            confirmedParticipantCount,
            estimatedTotalMinor: toJsonSafeNumber(summary.estimatedTotalMinor),
          }),
        );
        break;
      }
    }

    const key = `trips/${tripId}/${type.toLowerCase()}-${randomUUID()}.pdf`;
    const fileUrl = await this.storage.putObject(key, buffer, "application/pdf");

    return this.prisma.document.create({
      data: { tripId, type, fileUrl, generatedBy: user.id },
    });
  }

  async getDownload(documentId: string, user: AuthenticatedUser) {
    const document = await this.prisma.document.findUnique({ where: { id: documentId } });
    if (!document) {
      throw new NotFoundException("Document not found");
    }
    await this.tripsService.assertAccess(document.tripId, user);
    return { document, resolved: await this.storage.resolveDownload(document.fileUrl) };
  }
}
