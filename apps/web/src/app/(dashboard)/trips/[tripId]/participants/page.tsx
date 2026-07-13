"use client";

import { Fragment, FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import type { Participant } from "@/types/api";

const STATUS_STYLE: Record<string, string> = {
  INVITED: "bg-ink-400/10 text-ink-600",
  CONFIRMED: "bg-type-accommodation/10 text-type-accommodation",
  DECLINED: "bg-red-100 text-red-700",
  WAITLISTED: "bg-accent/10 text-accent-ink",
  CHECKED_IN: "bg-brand/10 text-brand-ink",
  CHECKED_OUT: "bg-ink-400/10 text-ink-600",
  CANCELLED: "bg-red-100 text-red-700",
};

export default function ParticipantsPage() {
  const { tripId } = useParams<{ tripId: string }>();
  const { apiFetch } = useAuth();
  const [participants, setParticipants] = useState<Participant[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ guestName: "", guestEmail: "" });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ emergencyContactName: "", emergencyContactPhone: "", dietaryNotes: "" });

  function load() {
    apiFetch(`/trips/${tripId}/participants`)
      .then((data) => setParticipants(data as Participant[]))
      .catch(() => setError("Couldn't load participants."));
  }

  useEffect(load, [apiFetch, tripId]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form.guestName.trim()) return;
    setIsSubmitting(true);
    try {
      await apiFetch(`/trips/${tripId}/participants`, {
        method: "POST",
        body: JSON.stringify({ guestName: form.guestName, guestEmail: form.guestEmail || undefined }),
      });
      setForm({ guestName: "", guestEmail: "" });
      load();
    } catch {
      setError("Couldn't add participant.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function bulkInvite(e: FormEvent) {
    e.preventDefault();
    const rows = bulkText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [guestName, guestEmail] = line.split(",").map((s) => s.trim());
        return { guestName, guestEmail: guestEmail || undefined };
      })
      .filter((p) => p.guestName);
    if (rows.length === 0) return;
    await apiFetch(`/trips/${tripId}/participants/bulk-invite`, {
      method: "POST",
      body: JSON.stringify({ participants: rows }),
    });
    setBulkText("");
    load();
  }

  async function setStatus(id: string, status: string) {
    await apiFetch(`/trips/${tripId}/participants/${id}`, { method: "PATCH", body: JSON.stringify({ status }) });
    load();
  }

  async function checkIn(id: string) {
    await apiFetch(`/trips/${tripId}/participants/${id}/check-in`, { method: "POST" });
    load();
  }

  async function checkOut(id: string) {
    await apiFetch(`/trips/${tripId}/participants/${id}/check-out`, { method: "POST" });
    load();
  }

  async function remove(id: string) {
    await apiFetch(`/trips/${tripId}/participants/${id}`, { method: "DELETE" });
    load();
  }

  function startEdit(p: Participant) {
    setExpandedId(p.id === expandedId ? null : p.id);
    setEditForm({
      emergencyContactName: p.emergencyContactName ?? "",
      emergencyContactPhone: p.emergencyContactPhone ?? "",
      dietaryNotes: p.dietaryNotes ?? "",
    });
  }

  async function saveEdit(id: string) {
    await apiFetch(`/trips/${tripId}/participants/${id}`, { method: "PATCH", body: JSON.stringify(editForm) });
    setExpandedId(null);
    load();
  }

  return (
    <div>
      <Link href={`/trips/${tripId}`} className="mb-2 inline-block text-sm text-ink-600 hover:text-brand">
        ← Trip overview
      </Link>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-ink-900">
          Participants {participants && <span className="text-base font-normal text-ink-400">({participants.length})</span>}
        </h1>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-400">
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Driver</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {participants?.map((p) => (
                <Fragment key={p.id}>
                  <tr className="border-b border-line last:border-0">
                    <td className="px-4 py-3 font-medium text-ink-900">
                      {p.user ? `${p.user.firstName} ${p.user.lastName}` : p.guestName}
                      {p.isGroupLeader && <span className="ml-2 rounded bg-accent/10 px-1.5 py-0.5 text-[10px] font-semibold text-accent-ink">LEADER</span>}
                    </td>
                    <td className="px-4 py-3 text-ink-600">{p.user?.email ?? p.guestEmail ?? "—"}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${STATUS_STYLE[p.status]}`}>
                        {p.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-ink-600">{p.isDriver ? "Yes" : "—"}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-2 text-xs">
                        {(p.status === "INVITED" || p.status === "WAITLISTED") && (
                          <>
                            <button onClick={() => setStatus(p.id, "CONFIRMED")} className="font-semibold text-type-accommodation hover:underline">
                              Confirm
                            </button>
                            <button onClick={() => setStatus(p.id, "DECLINED")} className="font-semibold text-red-600 hover:underline">
                              Decline
                            </button>
                          </>
                        )}
                        {p.status === "CONFIRMED" && (
                          <button onClick={() => checkIn(p.id)} className="font-semibold text-brand hover:underline">
                            Check in
                          </button>
                        )}
                        {p.status === "CHECKED_IN" && (
                          <button onClick={() => checkOut(p.id)} className="font-semibold text-brand hover:underline">
                            Check out
                          </button>
                        )}
                        <button onClick={() => startEdit(p)} className="text-ink-600 hover:underline">
                          Details
                        </button>
                        <button onClick={() => remove(p.id)} className="text-red-600 hover:underline">
                          Remove
                        </button>
                      </div>
                    </td>
                  </tr>
                  {expandedId === p.id && (
                    <tr className="border-b border-line bg-paper-0">
                      <td colSpan={5} className="px-4 py-4">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <Field
                            label="Emergency contact name"
                            value={editForm.emergencyContactName}
                            onChange={(e) => setEditForm((f) => ({ ...f, emergencyContactName: e.target.value }))}
                          />
                          <Field
                            label="Emergency contact phone"
                            value={editForm.emergencyContactPhone}
                            onChange={(e) => setEditForm((f) => ({ ...f, emergencyContactPhone: e.target.value }))}
                          />
                          <Field
                            label="Dietary notes"
                            value={editForm.dietaryNotes}
                            onChange={(e) => setEditForm((f) => ({ ...f, dietaryNotes: e.target.value }))}
                          />
                        </div>
                        <div className="mt-3 flex gap-2">
                          <Button className="px-3 py-1.5 text-xs" onClick={() => saveEdit(p.id)}>
                            Save
                          </Button>
                          <Button variant="ghost" className="px-3 py-1.5 text-xs" onClick={() => setExpandedId(null)}>
                            Cancel
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
              {participants?.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-ink-400">
                    No participants yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>

        <div className="flex flex-col gap-4">
          <Card className="p-4">
            <h2 className="mb-3 text-sm font-bold text-ink-900">Add participant</h2>
            <form onSubmit={onSubmit} className="flex flex-col gap-3">
              <Field label="Name" value={form.guestName} onChange={(e) => setForm((f) => ({ ...f, guestName: e.target.value }))} required />
              <Field label="Email (optional)" type="email" value={form.guestEmail} onChange={(e) => setForm((f) => ({ ...f, guestEmail: e.target.value }))} />
              {error && <p className="text-xs text-red-600">{error}</p>}
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Adding…" : "Add participant"}
              </Button>
            </form>
          </Card>

          <Card className="p-4">
            <h2 className="mb-1 text-sm font-bold text-ink-900">Bulk invite</h2>
            <p className="mb-3 text-xs text-ink-400">One per line: Name, email</p>
            <form onSubmit={bulkInvite} className="flex flex-col gap-3">
              <textarea
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={"Mike Lee, mike@example.com\nSara Wong, sara@example.com"}
                rows={5}
                className="rounded-lg border border-line-strong bg-paper-1 px-3 py-2 text-xs"
              />
              <Button type="submit" variant="ghost">
                Invite all
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
