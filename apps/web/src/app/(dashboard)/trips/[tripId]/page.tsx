"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { Card } from "@/components/ui/card";
import type { Trip } from "@/types/api";

export default function TripOverviewPage() {
  const { tripId } = useParams<{ tripId: string }>();
  const { apiFetch } = useAuth();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch(`/trips/${tripId}`)
      .then((data) => setTrip(data as Trip))
      .catch(() => setError("Couldn't load this trip."));
  }, [apiFetch, tripId]);

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!trip) return <p className="text-sm text-ink-400">Loading…</p>;

  const dateOpts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" };

  return (
    <div>
      <Link href="/trips" className="mb-2 inline-block text-sm text-ink-600 hover:text-brand">
        ← Trips
      </Link>
      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-ink-900">{trip.name}</h1>
          <p className="mt-1 text-sm text-ink-600">
            {trip.destination}, {trip.country} · {new Date(trip.startDate).toLocaleDateString("en-US", dateOpts)} –{" "}
            {new Date(trip.endDate).toLocaleDateString("en-US", dateOpts)}
          </p>
        </div>
        <span className="rounded-full bg-accent/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-accent-ink">
          {trip.status}
        </span>
      </div>

      {trip.description && <p className="mb-6 max-w-2xl text-sm text-ink-600">{trip.description}</p>}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-7">
        <NavCard href={`/trips/${trip.id}/itinerary`} title="Itinerary" subtitle="Day-by-day plan" />
        <NavCard href={`/trips/${trip.id}/budget`} title="Budget" subtitle="Costs & totals" />
        <NavCard href={`/trips/${trip.id}/transportation`} title="Transportation" subtitle="Bookings & vehicles" />
        <NavCard href={`/trips/${trip.id}/accommodation`} title="Accommodation" subtitle="Stays & rooms" />
        <NavCard href={`/trips/${trip.id}/participants`} title="Participants" subtitle="Guests & drivers" />
        <NavCard href={`/trips/${trip.id}/documents`} title="Documents" subtitle="PDF exports" />
        <NavCard href={`/trips/${trip.id}/map`} title="Map" subtitle="Routes & directions" />
      </div>
    </div>
  );
}

function NavCard({ href, title, subtitle, disabled }: { href: string; title: string; subtitle: string; disabled?: boolean }) {
  const content = (
    <Card className={`p-4 ${disabled ? "opacity-50" : "transition-shadow hover:shadow-md"}`}>
      <p className="font-semibold text-ink-900">{title}</p>
      <p className="mt-1 text-xs text-ink-400">{subtitle}</p>
    </Card>
  );
  if (disabled) return content;
  return <Link href={href}>{content}</Link>;
}
