import { Logger, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from "@nestjs/websockets";
import { Server, Socket } from "socket.io";
import { PrismaService } from "../../database/prisma.service";
import { TripsService } from "../trips/trips.service";
import { AuthenticatedUser } from "../../common/types/authenticated-user";

interface AuthedSocket extends Socket {
  data: { user?: AuthenticatedUser };
}

// Live multi-editor sync for the itinerary builder — see
// docs/03-api-design.md §5. Nginx must forward /v1/ws/ with the Upgrade
// header (see infra/nginx/conf.d/tourism-planner.conf).
@WebSocketGateway({
  namespace: "/v1/ws/trips",
  cors: { origin: true, credentials: true },
})
export class ItineraryGateway implements OnGatewayConnection {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(ItineraryGateway.name);

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly tripsService: TripsService,
  ) {}

  async handleConnection(client: AuthedSocket) {
    try {
      const token = client.handshake.auth?.token as string | undefined;
      if (!token) throw new UnauthorizedException();
      const payload = this.jwt.verify<{ sub: string }>(token, {
        secret: this.config.getOrThrow<string>("JWT_ACCESS_SECRET"),
      });
      const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
      if (!user || !user.isActive) throw new UnauthorizedException();
      client.data.user = { id: user.id, email: user.email, role: user.role, agencyId: user.agencyId };
    } catch {
      client.disconnect(true);
    }
  }

  @SubscribeMessage("trip:join")
  async onJoinTrip(@ConnectedSocket() client: AuthedSocket, @MessageBody() payload: { tripId: string }) {
    const user = client.data.user;
    if (!user) return;
    try {
      await this.tripsService.assertAccess(payload.tripId, user);
      await client.join(this.room(payload.tripId));
    } catch {
      client.emit("trip:join:denied", { tripId: payload.tripId });
    }
  }

  @SubscribeMessage("trip:leave")
  async onLeaveTrip(@ConnectedSocket() client: AuthedSocket, @MessageBody() payload: { tripId: string }) {
    await client.leave(this.room(payload.tripId));
  }

  emitItemCreated(tripId: string, item: unknown) {
    this.server.to(this.room(tripId)).emit("item:created", item);
  }

  emitItemUpdated(tripId: string, item: unknown) {
    this.server.to(this.room(tripId)).emit("item:updated", item);
  }

  emitItemDeleted(tripId: string, itemId: string) {
    this.server.to(this.room(tripId)).emit("item:deleted", { id: itemId });
  }

  emitItemsReordered(tripId: string, moves: unknown) {
    this.server.to(this.room(tripId)).emit("item:reordered", moves);
  }

  private room(tripId: string) {
    return `trip:${tripId}`;
  }
}
