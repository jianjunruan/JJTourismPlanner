"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { ApiError } from "@/lib/api-client";
import { Card } from "@/components/ui/card";
import type { ItineraryDay } from "@/types/api";

function mapsSearchUrl(location: string) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`;
}

function mapsDirectionsUrl(stops: string[]) {
  if (stops.length < 2) return mapsSearchUrl(stops[0] ?? "");
  const origin = stops[0];
  const destination = stops[stops.length - 1];
  const waypoints = stops.slice(1, -1);
  const params = new URLSearchParams({ api: "1", origin, destination });
  if (waypoints.length) params.set("waypoints", waypoints.join("|"));
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

interface RouteResponse {
  legs: { startAddress: string; endAddress: string; distanceMeters: number; durationSeconds: number }[];
  stopCount: number;
}

export default function MapPage() {
  const { tripId } = useParams<{ tripId: string }>();
  const { apiFetch } = useAuth();
  const [days, setDays] = useState<ItineraryDay[] | null>(null);
  const [selectedDayId, setSelectedDayId] = useState<string | null>(null);
  const [route, setRoute] = useState<RouteResponse | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch(`/trips/${tripId}/itinerary`).then((data) => {
      const d = data as ItineraryDay[];
      setDays(d);
      setSelectedDayId(d[0]?.id ?? null);
    });
  }, [apiFetch, tripId]);

  const selectedDay = days?.find((d) => d.id === selectedDayId) ?? null;
  const stopsWithLocation = useMemo(
    () => (selectedDay?.items ?? []).filter((i) => i.location).map((i) => ({ id: i.id, title: i.title, location: i.location as string })),
    [selectedDay],
  );

  useEffect(() => {
    if (!selectedDay) return;
    setRoute(null);
    setRouteError(null);
    apiFetch(`/trips/${tripId}/route?date=${selectedDay.date.slice(0, 10)}`)
      .then((data) => setRoute(data as RouteResponse))
      .catch((err) => setRouteError(err instanceof ApiError ? err.message : "Couldn't compute route"));
  }, [apiFetch, tripId, selectedDay]);

  return (
    <div>
      <Link href={`/trips/${tripId}`} className="mb-2 inline-block text-sm text-ink-600 hover:text-brand">
        ← Trip overview
      </Link>
      <h1 className="mb-6 text-2xl font-bold text-ink-900">Map &amp; Routes</h1>

      <div className="mb-5 flex flex-wrap gap-2">
        {days?.map((d, idx) => (
          <button
            key={d.id}
            onClick={() => setSelectedDayId(d.id)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
              d.id === selectedDayId ? "bg-brand text-white" : "border border-line-strong bg-paper-1 text-ink-600"
            }`}
          >
            Day {idx + 1}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-ink-900">Stops with a location</h2>
            {stopsWithLocation.length > 1 && (
              <a
                href={mapsDirectionsUrl(stopsWithLocation.map((s) => s.location))}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold text-brand hover:underline"
              >
                Open full route in Google Maps ↗
              </a>
            )}
          </div>
          {stopsWithLocation.length === 0 ? (
            <p className="text-sm text-ink-400">No itinerary items with a location on this day yet.</p>
          ) : (
            <ol className="flex flex-col gap-2">
              {stopsWithLocation.map((s, i) => (
                <li key={s.id} className="flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-2 text-sm">
                  <span>
                    <span className="mr-2 font-mono text-xs text-ink-400">{i + 1}</span>
                    <span className="font-medium text-ink-900">{s.title}</span>
                    <span className="ml-2 text-ink-600">{s.location}</span>
                  </span>
                  <a href={mapsSearchUrl(s.location)} target="_blank" rel="noopener noreferrer" className="whitespace-nowrap text-xs font-semibold text-brand hover:underline">
                    Open ↗
                  </a>
                </li>
              ))}
            </ol>
          )}
          <p className="mt-3 text-xs text-ink-400">
            These links work without any API key — they open Google Maps directly in a new tab.
          </p>
        </Card>

        <Card className="p-5">
          <h2 className="mb-3 text-sm font-bold text-ink-900">Distance &amp; travel time</h2>
          {routeError ? (
            <div className="rounded-lg border border-dashed border-line-strong p-4 text-xs text-ink-400">
              <p className="mb-1 font-semibold text-ink-600">Google Maps integration not configured</p>
              <p>{routeError}</p>
              <p className="mt-2">
                Set <code className="rounded bg-paper-2 px-1 py-0.5 font-mono">GOOGLE_MAPS_API_KEY</code> on the API to enable computed
                driving distances and durations between stops.
              </p>
            </div>
          ) : route && route.legs.length > 0 ? (
            <ul className="flex flex-col gap-2 text-sm">
              {route.legs.map((leg, i) => (
                <li key={i} className="rounded-lg border border-line px-3 py-2">
                  <p className="text-ink-900">
                    {leg.startAddress} → {leg.endAddress}
                  </p>
                  <p className="font-mono text-xs tabular text-ink-600">
                    {(leg.distanceMeters / 1000).toFixed(1)} km · {Math.round(leg.durationSeconds / 60)} min
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-400">Add at least two stops with locations to compute a route.</p>
          )}
        </Card>
      </div>
    </div>
  );
}
