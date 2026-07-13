import type { ItineraryDay, ItineraryItem, Trip } from "@prisma/client";
import { drawFooter, drawHeader, drawSectionTitle, INK, MUTED } from "./pdf-renderer";
import { formatMoneyDisplay } from "../../../common/utils/money";

type DayWithItems = ItineraryDay & { items: ItineraryItem[] };

export function buildItineraryPdf(doc: PDFKit.PDFDocument, trip: Trip, days: DayWithItems[]) {
  const dateRange = `${trip.startDate.toDateString()} – ${trip.endDate.toDateString()}`;
  drawHeader(doc, trip.name, `${trip.destination}, ${trip.country} · ${dateRange}`);

  for (const day of days) {
    drawSectionTitle(doc, `Day ${day.dayNumber} — ${day.date.toDateString()}`);
    if (day.items.length === 0) {
      doc.fillColor(MUTED).fontSize(9).font("Helvetica-Oblique").text("No activities planned.");
      continue;
    }
    for (const item of day.items) {
      const time = item.startDateTime.toISOString().slice(11, 16);
      doc
        .fillColor(INK)
        .fontSize(10)
        .font("Helvetica-Bold")
        .text(`${time}  ${item.title}`, { continued: false });
      const details: string[] = [item.type];
      if (item.location) details.push(item.location);
      if (item.estimatedCostMinor) details.push(formatMoneyDisplay(item.estimatedCostMinor, item.currency));
      doc.fillColor(MUTED).fontSize(9).font("Helvetica").text(details.join(" · "));
      if (item.notes) {
        doc.fillColor(MUTED).fontSize(9).font("Helvetica-Oblique").text(item.notes);
      }
      doc.moveDown(0.4);
    }
  }

  drawFooter(doc);
}
