import { z } from "zod";

export const DocumentType = {
  ITINERARY_PDF: "ITINERARY_PDF",
  PARTICIPANT_LIST: "PARTICIPANT_LIST",
  BUDGET_REPORT: "BUDGET_REPORT",
  TRIP_SUMMARY: "TRIP_SUMMARY",
} as const;
export type DocumentType = (typeof DocumentType)[keyof typeof DocumentType];

export const generateDocumentSchema = z.object({
  type: z.nativeEnum(DocumentType),
});
export type GenerateDocumentInput = z.infer<typeof generateDocumentSchema>;
