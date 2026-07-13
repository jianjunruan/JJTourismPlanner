"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { Trip } from "@/types/api";

const STATUS_STYLE: Record<string, string> = {
  DRAFT: "bg-ink-400/10 text-ink-600",
  PLANNING: "bg-accent/10 text-accent-ink",
  CONFIRMED: "bg-type-accommodation/10 text-type-accommodation",
  IN_PROGRESS: "bg-type-travel/10 text-type-travel",
  COMPLETED: "bg-brand/10 text-brand-ink",
  CANCELLED: "bg-red-100 text-red-700",
};

function formatDateRange(start: string, end: string) {
  const opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" };
  return `${new Date(start).toLocaleDateString("en-US", opts)} – ${new Date(end).toLocaleDateString("en-US", opts)}`;
}

export default function TripsPage() {
  const { apiFetch } = useAuth();
  const [trips, setTrips] = useState<Trip[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch("/trips")
      .then((data) => setTrips(data as Trip[]))
      .catch(() => setError("Couldn't load your trips."));
  }, [apiFetch]);

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-ink-900">My Trips</h1>
        <Link href="/trips/new">
          <Button>+ New Trip</Button>
        </Link>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {trips === null && !error && <p className="text-sm text-ink-400">Loading trips…</p>}

      {trips !== null && trips.length === 0 && (
        <Card className="p-10 text-center">
          <p className="mb-4 text-ink-600">You don&apos;t have any trips yet.</p>
          <Link href="/trips/new">
            <Button>Create your first trip</Button>
          </Link>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {trips?.map((trip) => (
          <Link key={trip.id} href={`/trips/${trip.id}`}>
            <Card className="h-full p-5 transition-shadow hover:shadow-md">
              <div className="mb-2 flex items-start justify-between gap-2">
                <h2 className="font-semibold text-ink-900">{trip.name}</h2>
                <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${STATUS_STYLE[trip.status]}`}>
                  {trip.status}
                </span>
              </div>
              <p className="text-sm text-ink-600">
                {trip.destination}, {trip.country}
              </p>
              <p className="mt-1 font-mono text-xs text-ink-400">{formatDateRange(trip.startDate, trip.endDate)}</p>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
