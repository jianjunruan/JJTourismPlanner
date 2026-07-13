import { Injectable, Logger } from "@nestjs/common";
import type { AiItineraryResult } from "@tourism-planner/shared";
import { GenerateItineraryRequest, LlmProvider } from "./llm.provider";

const MEAL_SLOTS = ["08:00", "12:30", "19:00"];
const ACTIVITY_SLOTS = ["10:00", "15:00"];

/**
 * Deterministic, no-network itinerary generator used when LLM_API_KEY isn't
 * configured. It composes from the same real, geocoded candidate places the
 * real LLM provider would receive (see docs/07-ai-architecture.md §2) — the
 * only thing missing versus a real model is the natural-language pacing
 * reasoning, not the grounding. This keeps the AI Planner feature fully
 * demoable without requiring a paid API key.
 */
@Injectable()
export class MockLlmProvider implements LlmProvider {
  readonly name = "mock";
  private readonly logger = new Logger(MockLlmProvider.name);

  async generateItinerary(request: GenerateItineraryRequest): Promise<AiItineraryResult> {
    this.logger.warn("Using MockLlmProvider — set LLM_API_KEY to enable real AI generation");

    const nonMealPlaces = request.candidatePlaces.filter(
      (p) => !p.types.includes("restaurant") && !p.types.includes("meal_takeaway"),
    );
    const mealPlaces = request.candidatePlaces.filter((p) => p.types.includes("restaurant"));
    const perDayBudgetMinor = Math.floor(request.budgetMinor / request.days);

    const days = Array.from({ length: request.days }, (_, dayIndex) => {
      const items: AiItineraryResult["days"][number]["items"] = [];

      MEAL_SLOTS.forEach((time, i) => {
        const place = mealPlaces[(dayIndex * MEAL_SLOTS.length + i) % Math.max(mealPlaces.length, 1)];
        items.push({
          placeId: place?.placeId ?? null,
          type: "MEAL",
          title: place ? `Meal at ${place.name}` : "Meal (choose a spot nearby)",
          suggestedTime: time,
          durationMinutes: 60,
          estimatedCostMinor: Math.round(perDayBudgetMinor * 0.15),
          location: place?.address ?? null,
          rationale: place ? `Highly-rated option near ${request.destination}.` : "No grounded candidates available for this slot.",
        });
      });

      ACTIVITY_SLOTS.forEach((time, i) => {
        const place = nonMealPlaces[(dayIndex * ACTIVITY_SLOTS.length + i) % Math.max(nonMealPlaces.length, 1)];
        const interest = request.interests[(dayIndex + i) % request.interests.length];
        items.push({
          placeId: place?.placeId ?? null,
          type: "ACTIVITY",
          title: place ? place.name : `Explore ${interest} in ${request.destination}`,
          suggestedTime: time,
          durationMinutes: 120,
          estimatedCostMinor: Math.round(perDayBudgetMinor * 0.25),
          location: place?.address ?? null,
          rationale: place
            ? `Matches your interest in ${interest}.`
            : `No grounded candidates for "${interest}" — add a Google Maps API key for real suggestions.`,
        });
      });

      return { dayNumber: dayIndex + 1, items };
    });

    return {
      limitedData: request.candidatePlaces.length === 0,
      budgetWarning:
        request.candidatePlaces.length === 0
          ? "Generated without live place data — connect GOOGLE_MAPS_API_KEY for grounded, real venue suggestions."
          : undefined,
      days,
    };
  }
}
