import type { Trip } from "@prisma/client";
import { drawFooter, drawHeader, drawSectionTitle, INK, MUTED } from "./pdf-renderer";
import { formatMoneyDisplay } from "../../../common/utils/money";

interface TripSummaryCounts {
  dayCount: number;
  itemCount: number;
  participantCount: number;
  confirmedParticipantCount: number;
  estimatedTotalMinor: number;
}

export function buildTripSummaryPdf(doc: PDFKit.PDFDocument, trip: Trip, counts: TripSummaryCounts) {
  drawHeader(doc, trip.name, `${trip.destination}, ${trip.country}`);

  drawSectionTitle(doc, "Overview");
  const rows: [string, string][] = [
    ["Status", trip.status],
    ["Dates", `${trip.startDate.toDateString()} – ${trip.endDate.toDateString()}`],
    ["Days planned", String(counts.dayCount)],
    ["Itinerary items", String(counts.itemCount)],
    ["Participants", `${counts.confirmedParticipantCount} confirmed / ${counts.participantCount} invited`],
    ["Estimated total cost", formatMoneyDisplay(counts.estimatedTotalMinor, trip.baseCurrency)],
  ];
  for (const [label, value] of rows) {
    doc.fillColor(MUTED).fontSize(10).font("Helvetica").text(label, { continued: true, width: 220 });
    doc.fillColor(INK).font("Helvetica-Bold").text(`  ${value}`);
  }

  if (trip.description) {
    drawSectionTitle(doc, "Description");
    doc.fillColor(INK).fontSize(10).font("Helvetica").text(trip.description);
  }

  drawFooter(doc);
}
