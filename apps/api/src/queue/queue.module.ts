import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { ConfigService } from "@nestjs/config";

// Central BullMQ connection config. Feature modules (ai-planner, documents)
// register their own queues via BullModule.registerQueue in their own
// module, reusing this shared Redis connection.
@Module({
  imports: [
    BullModule.forRootAsync({
      useFactory: (config: ConfigService) => ({
        connection: {
          host: new URL(config.getOrThrow<string>("REDIS_URL")).hostname,
          port: Number(new URL(config.getOrThrow<string>("REDIS_URL")).port || 6379),
        },
      }),
      inject: [ConfigService],
    }),
  ],
  exports: [BullModule],
})
export class QueueModule {}
