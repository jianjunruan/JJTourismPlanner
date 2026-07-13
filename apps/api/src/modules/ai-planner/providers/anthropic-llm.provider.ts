import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import Anthropic from "@anthropic-ai/sdk";
import { aiItineraryResultSchema, AiItineraryResult } from "@tourism-planner/shared";
import { GenerateItineraryRequest, LlmProvider } from "./llm.provider";

const SUBMIT_ITINERARY_TOOL = {
  name: "submit_itinerary",
  description: "Submit the composed day-by-day itinerary.",
  input_schema: {
    type: "object" as const,
    properties: {
      limitedData: { type: "boolean" as const, description: "true if the candidate place list was too sparse to build a full plan" },
      budgetWarning: { type: "string" as const, description: "Only set if the budget is unrealistic for this destination/duration" },
      days: {
        type: "array" as const,
        items: {
          type: "object" as const,
          properties: {
            dayNumber: { type: "number" as const },
            items: {
              type: "array" as const,
              items: {
                type: "object" as const,
                properties: {
                  placeId: { type: ["string", "null"] as const, description: "Must be a placeId from the candidate list, or null for generic items" },
                  type: { type: "string" as const, enum: ["TRAVEL", "MEAL", "ACTIVITY", "ATTRACTION", "SHOPPING", "ENTERTAINMENT", "NOTE"] },
                  title: { type: "string" as const },
                  suggestedTime: { type: "string" as const, description: "HH:mm 24-hour" },
                  durationMinutes: { type: "number" as const },
                  estimatedCostMinor: { type: "number" as const, description: "Integer cents" },
                  location: { type: ["string", "null"] as const },
                  rationale: { type: "string" as const, description: "One sentence on why this fits the traveler's interests/pacing" },
                },
                required: ["placeId", "type", "title", "suggestedTime", "durationMinutes", "estimatedCostMinor", "location", "rationale"],
              },
            },
          },
          required: ["dayNumber", "items"],
        },
      },
    },
    required: ["days"],
  },
};

/**
 * Composes an itinerary by asking Claude to select and sequence from a
 * pre-fetched, real candidate place list (never open-ended recall) — see
 * docs/07-ai-architecture.md §2-4 for the grounding rationale and prompt
 * contract. Structured output is enforced via forced tool use, not
 * "please respond in JSON" prompting, so parsing never has to guess.
 */
@Injectable()
export class AnthropicLlmProvider implements LlmProvider {
  readonly name = "anthropic";
  private readonly logger = new Logger(AnthropicLlmProvider.name);

  constructor(private readonly config: ConfigService) {}

  // Constructed lazily (not in the constructor) because this provider is
  // always instantiated by Nest's DI container even when the mock provider
  // is the one actually selected (see ai-planner.module.ts's factory) — an
  // eager `new Anthropic(...)` here would throw at boot for anyone running
  // without an LLM key configured.
  private getClient(): Anthropic {
    const apiKey = this.config.get<string>("LLM_API_KEY");
    if (!apiKey) {
      throw new Error("LLM_API_KEY is not configured");
    }
    return new Anthropic({ apiKey });
  }

  async generateItinerary(request: GenerateItineraryRequest): Promise<AiItineraryResult> {
    const client = this.getClient();
    const candidateList = request.candidatePlaces
      .map((p) => `- id=${p.placeId} name="${p.name}" types=${p.types.join("/")} rating=${p.rating ?? "n/a"} priceLevel=${p.priceLevel ?? "n/a"}`)
      .join("\n");

    const message = await client.messages.create({
      model: "claude-sonnet-5",
      max_tokens: 4096,
      system:
        "You are a trip planning assistant. You compose realistic, well-paced day-by-day itineraries. " +
        "You MUST only reference placeId values from the candidate list provided — never invent a venue. " +
        "Generic items with no specific venue (free time, travel between cities) may use placeId: null. " +
        "Keep pacing realistic: at most ~4 timed activities per day, meals spaced 4-6 hours apart. " +
        "Stay within the stated budget across the whole trip; if that's not realistic for this destination, " +
        "set budgetWarning to a short explanation instead of silently ignoring the budget.",
      messages: [
        {
          role: "user",
          content:
            `Destination: ${request.destination}\n` +
            `Days: ${request.days}\n` +
            `Total budget: ${(request.budgetMinor / 100).toFixed(2)} ${request.currency}\n` +
            `Interests: ${request.interests.join(", ")}\n\n` +
            `Candidate places (id / name / types / rating / priceLevel):\n${candidateList || "(none available)"}`,
        },
      ],
      tools: [SUBMIT_ITINERARY_TOOL],
      tool_choice: { type: "tool", name: "submit_itinerary" },
    });

    const toolUse = message.content.find((block) => block.type === "tool_use");
    if (!toolUse || toolUse.type !== "tool_use") {
      throw new Error("Claude did not return a structured itinerary");
    }

    const parsed = aiItineraryResultSchema.safeParse(toolUse.input);
    if (!parsed.success) {
      this.logger.error(`Claude output failed schema validation: ${parsed.error.message}`);
      throw new Error("AI-generated itinerary failed validation");
    }
    return parsed.data;
  }
}
