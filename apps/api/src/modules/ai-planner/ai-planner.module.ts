import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { AiPlannerController } from "./ai-planner.controller";
import { AiPlannerService, AI_PLANNER_QUEUE } from "./ai-planner.service";

// Registers the queue (producer side) + HTTP surface. Imported by
// AppModule (HTTP process). The consumer/processor is registered
// separately in AiPlannerWorkerModule, imported only by the worker
// process — see worker.module.ts for why the split matters.
@Module({
  imports: [BullModule.registerQueue({ name: AI_PLANNER_QUEUE })],
  controllers: [AiPlannerController],
  providers: [AiPlannerService],
  exports: [AiPlannerService],
})
export class AiPlannerModule {}
