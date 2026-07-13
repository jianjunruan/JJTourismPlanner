import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AiPlannerModule } from "./ai-planner.module";
import { AiPlannerProcessor } from "./ai-planner.processor";
import { AnthropicLlmProvider } from "./providers/anthropic-llm.provider";
import { MockLlmProvider } from "./providers/mock-llm.provider";
import { LLM_PROVIDER } from "./providers/llm.provider";
import { MapsModule } from "../maps/maps.module";

// Consumer/processor side of the AI planner — imported only by
// WorkerModule (the BullMQ worker process), never by the HTTP AppModule.
// Both AnthropicLlmProvider and MockLlmProvider are always instantiated by
// Nest's DI container (module providers are eager), so provider selection
// happens via this factory rather than conditionally registering a class —
// see AnthropicLlmProvider's constructor comment for why it can't just
// throw eagerly when unconfigured.
@Module({
  imports: [AiPlannerModule, MapsModule],
  providers: [
    AiPlannerProcessor,
    AnthropicLlmProvider,
    MockLlmProvider,
    {
      provide: LLM_PROVIDER,
      useFactory: (config: ConfigService, anthropic: AnthropicLlmProvider, mock: MockLlmProvider) =>
        config.get<string>("LLM_API_KEY") ? anthropic : mock,
      inject: [ConfigService, AnthropicLlmProvider, MockLlmProvider],
    },
  ],
})
export class AiPlannerWorkerModule {}
