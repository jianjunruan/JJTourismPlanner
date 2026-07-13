"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { createTripSchema } from "@tourism-planner/shared";
import { useAuth } from "@/lib/auth-context";
import { ApiError } from "@/lib/api-client";
import { Field } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Trip } from "@/types/api";

export default function NewTripPage() {
  const { apiFetch } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState({
    name: "",
    destination: "",
    country: "",
    startDate: "",
    endDate: "",
    maxParticipants: "",
    description: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function update(field: keyof typeof form) {
    return (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm((f) => ({ ...f, [field]: e.target.value }));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = createTripSchema.safeParse({
      ...form,
      maxParticipants: form.maxParticipants ? Number(form.maxParticipants) : undefined,
      description: form.description || undefined,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid input");
      return;
    }
    setIsSubmitting(true);
    try {
      const trip = (await apiFetch("/trips", { method: "POST", body: JSON.stringify(parsed.data) })) as Trip;
      router.push(`/trips/${trip.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't create the trip. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg">
      <h1 className="mb-6 text-2xl font-bold text-ink-900">New Trip</h1>
      <Card className="p-6">
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <Field label="Trip name" value={form.name} onChange={update("name")} placeholder="Bali Group Trip" required />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Destination" value={form.destination} onChange={update("destination")} placeholder="Bali" required />
            <Field label="Country" value={form.country} onChange={update("country")} placeholder="Indonesia" required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start date" type="date" value={form.startDate} onChange={update("startDate")} required />
            <Field label="End date" type="date" value={form.endDate} onChange={update("endDate")} required />
          </div>
          <Field
            label="Max participants"
            type="number"
            min={1}
            value={form.maxParticipants}
            onChange={update("maxParticipants")}
            placeholder="24"
          />
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold uppercase tracking-wide text-ink-400">Description</label>
            <textarea
              className="rounded-lg border border-line-strong bg-paper-1 px-3 py-2 text-sm text-ink-900 focus:outline-none focus:ring-2 focus:ring-brand"
              rows={3}
              value={form.description}
              onChange={update("description")}
            />
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Creating…" : "Create trip"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
