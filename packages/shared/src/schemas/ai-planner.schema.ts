import { z } from "zod";

export const generateAiItinerarySchema = z.object({
  destination: z.string().min(1).max(160),
  budgetMinor: z.number().int().positive(),
  currency: z.string().length(3).default("USD"),
  days: z.number().int().min(1).max(30),
  interests: z.array(z.string().min(1).max(60)).min(1).max(10),
});
export type GenerateAiItineraryInput = z.infer<typeof generateAiItinerarySchema>;

export const AiSuggestionStatus = {
  PENDING: "PENDING",
  COMPLETED: "COMPLETED",
  FAILED: "FAILED",
} as const;
export type AiSuggestionStatus = (typeof AiSuggestionStatus)[keyof typeof AiSuggestionStatus];

// Structured shape the LLM (or the offline mock provider) must produce —
// validated server-side before it's ever persisted or shown to a user.
export const aiItineraryResultSchema = z.object({
  limitedData: z.boolean().default(false),
  budgetWarning: z.string().optional(),
  days: z
    .array(
      z.object({
        dayNumber: z.number().int().positive(),
        items: z.array(
          z.object({
            placeId: z.string().nullable(),
            type: z.string(),
            title: z.string(),
            suggestedTime: z.string(), // "HH:mm"
            durationMinutes: z.number().int().positive(),
            estimatedCostMinor: z.number().int().nonnegative(),
            location: z.string().nullable(),
            rationale: z.string(),
          }),
        ),
      }),
    )
    .min(1),
});
export type AiItineraryResult = z.infer<typeof aiItineraryResultSchema>;

export const applyAiSuggestionSchema = z.object({
  tripName: z.string().min(1).max(160),
  country: z.string().min(1).max(120),
  startDate: z.coerce.date(),
});
export type ApplyAiSuggestionInput = z.infer<typeof applyAiSuggestionSchema>;
