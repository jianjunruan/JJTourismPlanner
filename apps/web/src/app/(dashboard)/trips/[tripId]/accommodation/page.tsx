"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AccommodationType } from "@tourism-planner/shared";
import { useAuth } from "@/lib/auth-context";
import { formatMoney } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import type { AccommodationBooking, Participant } from "@/types/api";

export default function AccommodationPage() {
  const { tripId } = useParams<{ tripId: string }>();
  const { apiFetch } = useAuth();
  const [bookings, setBookings] = useState<AccommodationBooking[] | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [roomForms, setRoomForms] = useState<Record<string, { label: string; capacity: string }>>({});

  const [form, setForm] = useState<{
    name: string;
    type: AccommodationType;
    checkInDate: string;
    checkOutDate: string;
    cost: string;
  }>({
    name: "",
    type: AccommodationType.HOTEL,
    checkInDate: "",
    checkOutDate: "",
    cost: "",
  });

  function loadAll() {
    apiFetch(`/trips/${tripId}/accommodation`).then((d) => setBookings(d as AccommodationBooking[]));
    apiFetch(`/trips/${tripId}/participants`).then((d) => setParticipants(d as Participant[]));
  }

  useEffect(loadAll, [apiFetch, tripId]);

  async function createBooking(e: FormEvent) {
    e.preventDefault();
    await apiFetch(`/trips/${tripId}/accommodation`, {
      method: "POST",
      body: JSON.stringify({
        name: form.name,
        type: form.type,
        checkInDate: new Date(form.checkInDate).toISOString(),
        checkOutDate: new Date(form.checkOutDate).toISOString(),
        costMinor: Math.round(Number(form.cost || 0) * 100),
        currency: "USD",
      }),
    });
    setForm({ name: "", type: AccommodationType.HOTEL, checkInDate: "", checkOutDate: "", cost: "" });
    loadAll();
  }

  async function addRoom(bookingId: string) {
    const values = roomForms[bookingId] ?? { label: "", capacity: "2" };
    if (!values.label.trim()) return;
    await apiFetch(`/trips/${tripId}/accommodation/${bookingId}/rooms`, {
      method: "POST",
      body: JSON.stringify({ label: values.label, capacity: Number(values.capacity || 2) }),
    });
    setRoomForms((f) => ({ ...f, [bookingId]: { label: "", capacity: "2" } }));
    loadAll();
  }

  async function assignParticipant(bookingId: string, roomId: string, participantId: string) {
    if (!participantId) return;
    await apiFetch(`/trips/${tripId}/accommodation/${bookingId}/rooms/${roomId}/assignments`, {
      method: "POST",
      body: JSON.stringify({ participantId }),
    });
    loadAll();
  }

  async function deleteBooking(id: string) {
    await apiFetch(`/trips/${tripId}/accommodation/${id}`, { method: "DELETE" });
    loadAll();
  }

  return (
    <div>
      <Link href={`/trips/${tripId}`} className="mb-2 inline-block text-sm text-ink-600 hover:text-brand">
        ← Trip overview
      </Link>
      <h1 className="mb-6 text-2xl font-bold text-ink-900">Accommodation</h1>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
        <div className="flex flex-col gap-4">
          {bookings?.map((b) => (
            <Card key={b.id} className="p-5">
              <div className="mb-3 flex items-start justify-between">
                <div>
                  <p className="font-semibold text-ink-900">{b.name}</p>
                  <p className="text-xs text-ink-600">
                    {b.type} · {new Date(b.checkInDate).toLocaleDateString("en-US", { month: "short", day: "numeric" })} –{" "}
                    {new Date(b.checkOutDate).toLocaleDateString("en-US", { month: "short", day: "numeric" })} ·{" "}
                    <span className="font-mono tabular">{formatMoney(b.costMinor, b.currency)}</span>
                  </p>
                </div>
                <button onClick={() => deleteBooking(b.id)} className="text-xs text-red-600 hover:underline">
                  Delete
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {b.rooms.map((room) => (
                  <div key={room.id} className="rounded-lg border border-line p-2.5">
                    <div className="mb-1.5 flex items-center justify-between">
                      <p className="text-sm font-medium text-ink-900">{room.label}</p>
                      <span className="text-[11px] text-ink-400">
                        {room.assignments.length}/{room.capacity}
                      </span>
                    </div>
                    <ul className="mb-1.5 flex flex-col gap-0.5 text-xs text-ink-600">
                      {room.assignments.map((a) => (
                        <li key={a.id}>• {a.participant.guestName ?? a.participant.user?.firstName ?? "Guest"}</li>
                      ))}
                    </ul>
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        assignParticipant(b.id, room.id, e.target.value);
                        e.target.value = "";
                      }}
                      className="w-full rounded border border-line-strong px-2 py-1 text-xs"
                    >
                      <option value="" disabled>
                        + Assign roommate
                      </option>
                      {participants.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.guestName ?? p.user?.firstName}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              <div className="mt-3 flex gap-2">
                <input
                  placeholder="Room label (e.g. Room 101)"
                  value={roomForms[b.id]?.label ?? ""}
                  onChange={(e) => setRoomForms((f) => ({ ...f, [b.id]: { label: e.target.value, capacity: f[b.id]?.capacity ?? "2" } }))}
                  className="flex-1 rounded border border-line-strong px-2 py-1.5 text-xs"
                />
                <input
                  type="number"
                  min={1}
                  placeholder="Cap."
                  value={roomForms[b.id]?.capacity ?? "2"}
                  onChange={(e) => setRoomForms((f) => ({ ...f, [b.id]: { label: f[b.id]?.label ?? "", capacity: e.target.value } }))}
                  className="w-16 rounded border border-line-strong px-2 py-1.5 text-xs"
                />
                <Button type="button" variant="ghost" className="px-3 py-1.5 text-xs" onClick={() => addRoom(b.id)}>
                  + Room
                </Button>
              </div>
            </Card>
          ))}
          {bookings?.length === 0 && (
            <Card className="p-10 text-center text-ink-400">No accommodation bookings yet.</Card>
          )}
        </div>

        <Card className="h-fit p-4">
          <h2 className="mb-3 text-sm font-bold text-ink-900">Add booking</h2>
          <form onSubmit={createBooking} className="flex flex-col gap-3">
            <Field label="Name" placeholder="Ubud Resort & Spa" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required />
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold uppercase tracking-wide text-ink-400">Type</label>
              <select
                value={form.type}
                onChange={(e) => setForm((f) => ({ ...f, type: e.target.value as AccommodationType }))}
                className="rounded-lg border border-line-strong bg-paper-1 px-3 py-2 text-sm"
              >
                {Object.values(AccommodationType).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <Field label="Check-in" type="date" value={form.checkInDate} onChange={(e) => setForm((f) => ({ ...f, checkInDate: e.target.value }))} required />
            <Field label="Check-out" type="date" value={form.checkOutDate} onChange={(e) => setForm((f) => ({ ...f, checkOutDate: e.target.value }))} required />
            <Field label="Total cost ($)" type="number" min={0} step="0.01" value={form.cost} onChange={(e) => setForm((f) => ({ ...f, cost: e.target.value }))} />
            <Button type="submit">Add booking</Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
