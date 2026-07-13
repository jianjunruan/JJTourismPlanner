import { Controller, Get, ServiceUnavailableException } from "@nestjs/common";
import { InjectRedis } from "../../redis/inject-redis.decorator";
import Redis from "ioredis";
import { Public } from "../../common/decorators/public.decorator";
import { PrismaService } from "../../database/prisma.service";

@Controller("health")
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    @InjectRedis() private readonly redis: Redis,
  ) {}

  @Public()
  @Get()
  liveness() {
    return { status: "ok" };
  }

  @Public()
  @Get("db")
  async db() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { status: "ok" };
    } catch {
      throw new ServiceUnavailableException("Database unavailable");
    }
  }

  @Public()
  @Get("redis")
  async redisHealth() {
    try {
      const pong = await this.redis.ping();
      return { status: pong === "PONG" ? "ok" : "degraded" };
    } catch {
      throw new ServiceUnavailableException("Redis unavailable");
    }
  }
}
