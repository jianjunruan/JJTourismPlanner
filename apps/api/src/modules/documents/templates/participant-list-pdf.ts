import type { Trip, TripParticipant, User } from "@prisma/client";
import { drawFooter, drawHeader, drawSectionTitle, INK, MUTED } from "./pdf-renderer";

type ParticipantWithUser = TripParticipant & { user: Pick<User, "firstName" | "lastName" | "email"> | null };

export function buildParticipantListPdf(doc: PDFKit.PDFDocument, trip: Trip, participants: ParticipantWithUser[]) {
  drawHeader(doc, "Participant List", `${trip.name} · ${participants.length} participants`);

  drawSectionTitle(doc, "Roster");
  for (const p of participants) {
    const name = p.user ? `${p.user.firstName} ${p.user.lastName}` : (p.guestName ?? "Unnamed");
    const contact = p.user?.email ?? p.guestEmail ?? "—";
    doc.fillColor(INK).fontSize(10).font("Helvetica-Bold").text(`${name}${p.isGroupLeader ? "  (Group Leader)" : ""}${p.isDriver ? "  (Driver)" : ""}`);
    doc.fillColor(MUTED).fontSize(9).font("Helvetica").text(`${contact} · ${p.status}`);
    if (p.emergencyContactName || p.emergencyContactPhone) {
      doc.fillColor(MUTED).fontSize(9).text(`Emergency contact: ${p.emergencyContactName ?? "—"} ${p.emergencyContactPhone ?? ""}`);
    }
    if (p.dietaryNotes) {
      doc.fillColor(MUTED).fontSize(9).font("Helvetica-Oblique").text(`Dietary notes: ${p.dietaryNotes}`);
    }
    doc.moveDown(0.5);
  }

  drawFooter(doc);
}
