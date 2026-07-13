import "reflect-metadata";
import "./common/bigint-json.polyfill";
import { initSentry } from "./observability/sentry";

initSentry();

import { NestFactory } from "@nestjs/core";
import { Logger } from "nestjs-pino";
import { WorkerModule } from "./worker.module";

// Separate entrypoint from main.ts (no HTTP listener) — runs BullMQ
// processors registered by feature modules (currently the AI planner).
// Deployed as its own container; see infra/docker/docker-compose.prod.yml.
async function bootstrap() {
  const app = await NestFactory.createApplicationContext(WorkerModule, { bufferLogs: true });
  const logger = app.get(Logger);
  app.useLogger(logger);
  logger.log("Worker process started — listening for queued jobs");
}

bootstrap();
