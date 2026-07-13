"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { TransportMode } from "@tourism-planner/shared";
import { useAuth } from "@/lib/auth-context";
import { formatMoney } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import type { Participant, TransportationBooking, Vehicle } from "@/types/api";

export default function TransportationPage() {
  const { tripId } = useParams<{ tripId: string }>();
  const { apiFetch } = useAuth();
  const [bookings, setBookings] = useState<TransportationBooking[] | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[] | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);

  const [bookingForm, setBookingForm] = useState<{
    mode: TransportMode;
    pickupLocation: string;
    dropoffLocation: string;
    departureDateTime: string;
    arrivalDateTime: string;
    cost: string;
  }>({
    mode: TransportMode.BUS,
    pickupLocation: "",
    dropoffLocation: "",
    departureDateTime: "",
    arrivalDateTime: "",
    cost: "",
  });
  const [vehicleForm, setVehicleForm] = useState({ type: "", capacity: "", driverParticipantId: "" });

  function loadAll() {
    apiFetch(`/trips/${tripId}/transportation`).then((d) => setBookings(d as TransportationBooking[]));
    apiFetch(`/trips/${tripId}/vehicles`).then((d) => setVehicles(d as Vehicle[]));
    apiFetch(`/trips/${tripId}/participants`).then((d) => setParticipants(d as Participant[]));
  }

  useEffect(loadAll, [apiFetch, tripId]);

  async function createBooking(e: FormEvent) {
    e.preventDefault();
    await apiFetch(`/trips/${tripId}/transportation`, {
      method: "POST",
      body: JSON.stringify({
        mode: bookingForm.mode,
        pickupLocation: bookingForm.pickupLocation,
        dropoffLocation: bookingForm.dropoffLocation,
        departureDateTime: new Date(bookingForm.departureDateTime).toISOString(),
        arrivalDateTime: new Date(bookingForm.arrivalDateTime).toISOString(),
        costMinor: Math.round(Number(bookingForm.cost || 0) * 100),
        currency: "USD",
      }),
    });
    setBookingForm({ mode: TransportMode.BUS, pickupLocation: "", dropoffLocation: "", departureDateTime: "", arrivalDateTime: "", cost: "" });
    loadAll();
  }

  async function createVehicle(e: FormEvent) {
    e.preventDefault();
    await apiFetch(`/trips/${tripId}/vehicles`, {
      method: "POST",
      body: JSON.stringify({
        type: vehicleForm.type,
        capacity: Number(vehicleForm.capacity),
        driverParticipantId: vehicleForm.driverParticipantId || undefined,
      }),
    });
    setVehicleForm({ type: "", capacity: "", driverParticipantId: "" });
    loadAll();
  }

  async function assignRider(vehicleId: string, participantId: string) {
    if (!participantId) return;
    await apiFetch(`/trips/${tripId}/vehicles/${vehicleId}/assignments`, {
      method: "POST",
      body: JSON.stringify({ participantId }),
    });
    loadAll();
  }

  async function deleteBooking(id: string) {
    await apiFetch(`/trips/${tripId}/transportation/${id}`, { method: "DELETE" });
    loadAll();
  }

  return (
    <div>
      <Link href={`/trips/${tripId}`} className="mb-2 inline-block text-sm text-ink-600 hover:text-brand">
        ← Trip overview
      </Link>
      <h1 className="mb-6 text-2xl font-bold text-ink-900">Transportation</h1>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
        <div className="flex flex-col gap-6">
          <Card className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-400">
                  <th className="px-4 py-3">Mode</th>
                  <th className="px-4 py-3">Route</th>
                  <th className="px-4 py-3">Departs</th>
                  <th className="px-4 py-3">Cost</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {bookings?.map((b) => (
                  <tr key={b.id} className="border-b border-line last:border-0">
                    <td className="px-4 py-3 font-medium text-ink-900">{b.mode}</td>
                    <td className="px-4 py-3 text-ink-600">
                      {b.pickupLocation} → {b.dropoffLocation}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular text-ink-600">
                      {new Date(b.departureDateTime).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                    </td>
                    <td className="px-4 py-3 font-mono tabular text-ink-900">{formatMoney(b.costMinor, b.currency)}</td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => deleteBooking(b.id)} className="text-xs text-red-600 hover:underline">
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
                {bookings?.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-ink-400">
                      No transportation bookings yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </Card>

          <div>
            <h2 className="mb-3 text-lg font-bold text-ink-900">Vehicles</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {vehicles?.map((v) => (
                <Card key={v.id} className="p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="font-semibold text-ink-900">{v.type}</p>
                    <span className="text-xs text-ink-400">{v.assignedRiders.length}/{v.capacity} seats</span>
                  </div>
                  <p className="mb-2 text-xs text-ink-600">
                    Driver: {v.driverParticipant ? v.driverParticipant.guestName ?? v.driverParticipant.user?.firstName : "Unassigned"}
                  </p>
                  <ul className="mb-2 flex flex-col gap-1 text-xs text-ink-600">
                    {v.assignedRiders.map((a) => (
                      <li key={a.id}>• {a.participant.guestName ?? a.participant.user?.firstName ?? "Rider"}</li>
                    ))}
                  </ul>
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      assignRider(v.id, e.target.value);
                      e.target.value = "";
                    }}
                    className="w-full rounded border border-line-strong px-2 py-1 text-xs"
                  >
                    <option value="" disabled>
                      + Assign rider
                    </option>
                    {participants.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.guestName ?? p.user?.firstName}
                      </option>
                    ))}
                  </select>
                </Card>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <Card className="p-4">
            <h2 className="mb-3 text-sm font-bold text-ink-900">Add booking</h2>
            <form onSubmit={createBooking} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold uppercase tracking-wide text-ink-400">Mode</label>
                <select
                  value={bookingForm.mode}
                  onChange={(e) => setBookingForm((f) => ({ ...f, mode: e.target.value as TransportMode }))}
                  className="rounded-lg border border-line-strong bg-paper-1 px-3 py-2 text-sm"
                >
                  {Object.values(TransportMode).map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <Field label="Pickup" value={bookingForm.pickupLocation} onChange={(e) => setBookingForm((f) => ({ ...f, pickupLocation: e.target.value }))} required />
              <Field label="Dropoff" value={bookingForm.dropoffLocation} onChange={(e) => setBookingForm((f) => ({ ...f, dropoffLocation: e.target.value }))} required />
              <Field label="Departs" type="datetime-local" value={bookingForm.departureDateTime} onChange={(e) => setBookingForm((f) => ({ ...f, departureDateTime: e.target.value }))} required />
              <Field label="Arrives" type="datetime-local" value={bookingForm.arrivalDateTime} onChange={(e) => setBookingForm((f) => ({ ...f, arrivalDateTime: e.target.value }))} required />
              <Field label="Cost ($)" type="number" min={0} step="0.01" value={bookingForm.cost} onChange={(e) => setBookingForm((f) => ({ ...f, cost: e.target.value }))} />
              <Button type="submit">Add booking</Button>
            </form>
          </Card>

          <Card className="p-4">
            <h2 className="mb-3 text-sm font-bold text-ink-900">Add vehicle</h2>
            <form onSubmit={createVehicle} className="flex flex-col gap-3">
              <Field label="Type" placeholder="Van" value={vehicleForm.type} onChange={(e) => setVehicleForm((f) => ({ ...f, type: e.target.value }))} required />
              <Field label="Capacity" type="number" min={1} value={vehicleForm.capacity} onChange={(e) => setVehicleForm((f) => ({ ...f, capacity: e.target.value }))} required />
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold uppercase tracking-wide text-ink-400">Driver (optional)</label>
                <select
                  value={vehicleForm.driverParticipantId}
                  onChange={(e) => setVehicleForm((f) => ({ ...f, driverParticipantId: e.target.value }))}
                  className="rounded-lg border border-line-strong bg-paper-1 px-3 py-2 text-sm"
                >
                  <option value="">None</option>
                  {participants.filter((p) => p.isDriver).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.guestName ?? p.user?.firstName}
                    </option>
                  ))}
                </select>
              </div>
              <Button type="submit">Add vehicle</Button>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
