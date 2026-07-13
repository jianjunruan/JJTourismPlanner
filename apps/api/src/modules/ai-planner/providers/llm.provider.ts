import type { AiItineraryResult } from "@tourism-planner/shared";
import type { PlaceResult } from "../../maps/providers/google-maps.provider";

export interface GenerateItineraryRequest {
  destination: string;
  days: number;
  budgetMinor: number;
  currency: string;
  interests: string[];
  /** Real, geocoded candidate places to select from — see docs/07-ai-architecture.md §2. Empty when Maps isn't configured. */
  candidatePlaces: PlaceResult[];
}

export interface LlmProvider {
  readonly name: string;
  generateItinerary(request: GenerateItineraryRequest): Promise<AiItineraryResult>;
}

export const LLM_PROVIDER = "LLM_PROVIDER";
