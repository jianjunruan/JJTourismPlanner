import { Injectable, NotFoundException } from "@nestjs/common";
import Redis from "ioredis";
import { InjectRedis } from "../../redis/inject-redis.decorator";
import { PrismaService } from "../../database/prisma.service";
import { AuthenticatedUser } from "../../common/types/authenticated-user";
import { TripsService } from "../trips/trips.service";
import { GoogleMapsProvider } from "./providers/google-maps.provider";

const GEOCODE_TTL_SECONDS = 7 * 24 * 60 * 60;
const PLACES_TTL_SECONDS = 7 * 24 * 60 * 60;

@Injectable()
export class MapsService {
  constructor(
    private readonly maps: GoogleMapsProvider,
    @InjectRedis() private readonly redis: Redis,
    private readonly prisma: PrismaService,
    private readonly tripsService: TripsService,
  ) {}

  private async cached<T>(key: string, ttlSeconds: number, fetcher: () => Promise<T>): Promise<T> {
    const hit = await this.redis.get(key);
    if (hit) return JSON.parse(hit) as T;
    const value = await fetcher();
    await this.redis.set(key, JSON.stringify(value), "EX", ttlSeconds);
    return value;
  }

  geocode(address: string) {
    return this.cached(`maps:geocode:${address.toLowerCase()}`, GEOCODE_TTL_SECONDS, () => this.maps.geocode(address));
  }

  placesSearch(query: string, near?: string) {
    const location = near ? this.parseLatLng(near) : undefined;
    const key = `maps:places:search:${query.toLowerCase()}:${near ?? ""}`;
    return this.cached(key, PLACES_TTL_SECONDS, () => this.maps.placesTextSearch(query, location));
  }

  nearby(lat: number, lng: number, type?: string) {
    const key = `maps:places:nearby:${lat.toFixed(4)},${lng.toFixed(4)}:${type ?? "any"}`;
    return this.cached(key, PLACES_TTL_SECONDS, () => this.maps.placesNearby(lat, lng, type));
  }

  async getRouteForDay(tripId: string, dateStr: string, user: AuthenticatedUser) {
    await this.tripsService.assertAccess(tripId, user);
    const day = await this.prisma.itineraryDay.findFirst({
      where: { tripId, date: new Date(dateStr) },
      include: { items: { where: { location: { not: null } }, orderBy: { startDateTime: "asc" } } },
    });
    if (!day) {
      throw new NotFoundException("No itinerary day found for that date");
    }
    const stops = day.items.map((i) => i.location as string);
    if (stops.length < 2) {
      return { legs: [], polyline: null, waypointOrder: [], stopCount: stops.length };
    }
    const [origin, ...rest] = stops;
    const destination = rest[rest.length - 1];
    const waypoints = rest.slice(0, -1);
    const route = await this.maps.directions(origin, destination, waypoints, false);
    return { ...route, stopCount: stops.length };
  }

  async optimizeRoute(tripId: string, dayId: string, user: AuthenticatedUser) {
    await this.tripsService.assertAccess(tripId, user);
    const day = await this.prisma.itineraryDay.findFirst({
      where: { id: dayId, tripId },
      include: { items: { where: { location: { not: null } }, orderBy: { startDateTime: "asc" } } },
    });
    if (!day) {
      throw new NotFoundException("Itinerary day not found on this trip");
    }
    const stops = day.items;
    if (stops.length < 2) {
      return { order: stops.map((s) => s.id) };
    }
    const [origin, ...rest] = stops;
    const destination = rest[rest.length - 1];
    const waypoints = rest.slice(0, -1);
    const route = await this.maps.directions(
      origin.location as string,
      destination.location as string,
      waypoints.map((w) => w.location as string),
      true,
    );
    // waypointOrder indexes into the `waypoints` array we sent (excludes
    // origin/destination) — remap back to itinerary item IDs.
    const orderedMiddle = route.waypointOrder.map((i) => waypoints[i].id);
    return { order: [origin.id, ...orderedMiddle, destination.id] };
  }

  private parseLatLng(value: string): { lat: number; lng: number } | undefined {
    const [lat, lng] = value.split(",").map(Number);
    if (Number.isNaN(lat) || Number.isNaN(lng)) return undefined;
    return { lat, lng };
  }
}
