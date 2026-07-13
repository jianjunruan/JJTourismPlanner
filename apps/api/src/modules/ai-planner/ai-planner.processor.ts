import { Inject, Logger } from "@nestjs/common";
import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Job } from "bullmq";
import { AiSuggestionStatus, Prisma } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { MapsService } from "../maps/maps.service";
import { GoogleMapsProvider, PlaceResult } from "../maps/providers/google-maps.provider";
import { LlmProvider, LLM_PROVIDER } from "./providers/llm.provider";
import { AI_PLANNER_QUEUE } from "./ai-planner.service";
import { captureException } from "../../observability/sentry";

@Processor(AI_PLANNER_QUEUE)
export class AiPlannerProcessor extends WorkerHost {
  private readonly logger = new Logger(AiPlannerProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mapsService: MapsService,
    private readonly googleMaps: GoogleMapsProvider,
    @Inject(LLM_PROVIDER) private readonly llm: LlmProvider,
  ) {
    super();
  }

  async process(job: Job<{ requestId: string }>) {
    const request = await this.prisma.aiSuggestionRequest.findUniqueOrThrow({ where: { id: job.data.requestId } });
    this.logger.log(`Generating itinerary for request ${request.id} via provider "${this.llm.name}"`);

    try {
      const candidatePlaces = await this.groundCandidates(request.destination, request.interests);
      const result = await this.llm.generateItinerary({
        destination: request.destination,
        days: request.days,
        budgetMinor: Number(request.budgetMinor),
        currency: request.currency,
        interests: request.interests,
        candidatePlaces,
      });

      await this.prisma.aiSuggestionRequest.update({
        where: { id: request.id },
        data: {
          status: AiSuggestionStatus.COMPLETED,
          resultJson: result as unknown as Prisma.InputJsonValue,
          completedAt: new Date(),
        },
      });
    } catch (err) {
      this.logger.error(`AI planner generation failed for request ${request.id}`, err instanceof Error ? err.stack : String(err));
      captureException(err);
      await this.prisma.aiSuggestionRequest.update({
        where: { id: request.id },
        data: { status: AiSuggestionStatus.FAILED, errorMessage: err instanceof Error ? err.message : "Unknown error" },
      });
    }
  }

  private async groundCandidates(destination: string, interests: string[]): Promise<PlaceResult[]> {
    if (!this.googleMaps.isConfigured) return [];
    const resultLists = await Promise.all(
      interests.map((interest) => this.mapsService.placesSearch(`${interest} in ${destination}`).catch(() => [] as PlaceResult[])),
    );
    const seen = new Map<string, PlaceResult>();
    for (const list of resultLists) {
      for (const place of list) {
        if (place.placeId) seen.set(place.placeId, place);
      }
    }
    return [...seen.values()].slice(0, 40);
  }
}
