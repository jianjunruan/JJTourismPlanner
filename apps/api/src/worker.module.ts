import { Module } from "@nestjs/common";
import { AppModule } from "./app.module";
import { AiPlannerWorkerModule } from "./modules/ai-planner/ai-planner-worker.module";

// Root module for the worker process (worker.ts). Wraps AppModule (so it
// shares config/database/redis/queue wiring with the HTTP process) and adds
// the consumer/processor side of any queue-backed feature — currently just
// the AI planner. Keeping processors out of AppModule itself is what
// prevents the HTTP process from also consuming jobs when both processes
// boot the "same" module tree; see ai-planner-worker.module.ts.
@Module({
  imports: [AppModule, AiPlannerWorkerModule],
})
export class WorkerModule {}
