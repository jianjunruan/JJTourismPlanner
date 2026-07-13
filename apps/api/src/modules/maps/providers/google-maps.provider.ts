import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  Client,
  TravelMode,
  UnitSystem,
} from "@googlemaps/google-maps-services-js";

export interface GeocodeResult {
  formattedAddress: string;
  latitude: number;
  longitude: number;
  placeId: string;
}

export interface PlaceResult {
  placeId: string;
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
  rating: number | null;
  priceLevel: number | null;
  types: string[];
}

export interface RouteLeg {
  startAddress: string;
  endAddress: string;
  distanceMeters: number;
  durationSeconds: number;
}

export interface RouteResult {
  legs: RouteLeg[];
  polyline: string | null;
  waypointOrder: number[];
}

/**
 * Thin wrapper around the Google Maps Node client. Every method throws
 * ServiceUnavailableException up front if no API key is configured, so
 * callers (and the rest of the app) degrade predictably instead of
 * crashing — see docs/01-architecture.md §9 on server-side-only API keys.
 */
@Injectable()
export class GoogleMapsProvider {
  private readonly logger = new Logger(GoogleMapsProvider.name);
  private readonly client = new Client({});
  private readonly apiKey?: string;

  constructor(private readonly config: ConfigService) {
    this.apiKey = this.config.get<string>("GOOGLE_MAPS_API_KEY") || undefined;
    if (!this.apiKey) {
      this.logger.warn("GOOGLE_MAPS_API_KEY not set — Maps endpoints will return 503 until configured");
    }
  }

  get isConfigured(): boolean {
    return !!this.apiKey;
  }

  private requireKey(): string {
    if (!this.apiKey) {
      throw new ServiceUnavailableException(
        "Google Maps integration is not configured. Set GOOGLE_MAPS_API_KEY to enable this feature.",
      );
    }
    return this.apiKey;
  }

  async geocode(address: string): Promise<GeocodeResult | null> {
    const key = this.requireKey();
    const res = await this.client.geocode({ params: { address, key } });
    const first = res.data.results[0];
    if (!first) return null;
    return {
      formattedAddress: first.formatted_address,
      latitude: first.geometry.location.lat,
      longitude: first.geometry.location.lng,
      placeId: first.place_id,
    };
  }

  async placesTextSearch(query: string, near?: { lat: number; lng: number }): Promise<PlaceResult[]> {
    const key = this.requireKey();
    const res = await this.client.textSearch({
      params: { query, location: near ? `${near.lat},${near.lng}` : undefined, key },
    });
    return res.data.results.map((r) => ({
      placeId: r.place_id ?? "",
      name: r.name ?? "Unknown",
      address: r.formatted_address ?? null,
      latitude: r.geometry?.location.lat ?? 0,
      longitude: r.geometry?.location.lng ?? 0,
      rating: r.rating ?? null,
      priceLevel: r.price_level ?? null,
      types: r.types ?? [],
    }));
  }

  async placesNearby(lat: number, lng: number, type?: string): Promise<PlaceResult[]> {
    const key = this.requireKey();
    const res = await this.client.placesNearby({
      params: { location: { lat, lng }, radius: 3000, type, key },
    });
    return res.data.results.map((r) => ({
      placeId: r.place_id ?? "",
      name: r.name ?? "Unknown",
      address: r.vicinity ?? null,
      latitude: r.geometry?.location.lat ?? 0,
      longitude: r.geometry?.location.lng ?? 0,
      rating: r.rating ?? null,
      priceLevel: r.price_level ?? null,
      types: r.types ?? [],
    }));
  }

  async directions(origin: string, destination: string, waypoints: string[], optimize: boolean): Promise<RouteResult> {
    const key = this.requireKey();
    const res = await this.client.directions({
      params: {
        origin,
        destination,
        waypoints: waypoints.length ? waypoints : undefined,
        optimize,
        mode: TravelMode.driving,
        units: UnitSystem.metric,
        key,
      },
    });
    const route = res.data.routes[0];
    if (!route) {
      return { legs: [], polyline: null, waypointOrder: [] };
    }
    return {
      legs: route.legs.map((leg) => ({
        startAddress: leg.start_address,
        endAddress: leg.end_address,
        distanceMeters: leg.distance.value,
        durationSeconds: leg.duration.value,
      })),
      polyline: route.overview_polyline?.points ?? null,
      waypointOrder: route.waypoint_order ?? [],
    };
  }
}
