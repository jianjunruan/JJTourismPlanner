"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { generateAiItinerarySchema } from "@tourism-planner/shared";
import { useAuth } from "@/lib/auth-context";
import { formatMoney } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";

const INTEREST_OPTIONS = ["Food", "Culture", "Adventure", "Beach", "Shopping", "Nightlife", "Nature", "Family-friendly"];

interface AiResultItem {
  placeId: string | null;
  type: string;
  title: string;
  suggestedTime: string;
  durationMinutes: number;
  estimatedCostMinor: number;
  location: string | null;
  rationale: string;
}
interface AiResult {
  limitedData: boolean;
  budgetWarning?: string;
  days: { dayNumber: number; items: AiResultItem[] }[];
}
interface AiRequest {
  id: string;
  status: "PENDING" | "COMPLETED" | "FAILED";
  destination: string;
  currency: string;
  resultJson: AiResult | null;
  errorMessage: string | null;
}

export default function AiPlannerPage() {
  const { apiFetch } = useAuth();
  const router = useRouter();

  const [form, setForm] = useState({ destination: "", budget: "", currency: "USD", days: "5" });
  const [interests, setInterests] = useState<string[]>([]);
  const [request, setRequest] = useState<AiRequest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [applyForm, setApplyForm] = useState({ tripName: "", country: "", startDate: "" });
  const [isApplying, setIsApplying] = useState(false);

  function toggleInterest(interest: string) {
    setInterests((prev) => (prev.includes(interest) ? prev.filter((i) => i !== interest) : [...prev, interest]));
  }

  async function onGenerate(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = generateAiItinerarySchema.safeParse({
      destination: form.destination,
      budgetMinor: Math.round(Number(form.budget || 0) * 100),
      currency: form.currency,
      days: Number(form.days),
      interests,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please fill in all fields");
      return;
    }
    setIsGenerating(true);
    setRequest(null);
    try {
      const created = (await apiFetch("/ai/planner/generate", { method: "POST", body: JSON.stringify(parsed.data) })) as AiRequest;
      setRequest(created);
      setApplyForm((f) => ({ ...f, tripName: `${parsed.data.destination} Trip`, country: "" }));
    } catch {
      setError("Couldn't start generation. Please try again.");
      setIsGenerating(false);
    }
  }

  useEffect(() => {
    if (!request || request.status !== "PENDING") {
      setIsGenerating(false);
      return;
    }
    pollRef.current = setInterval(async () => {
      const updated = (await apiFetch(`/ai/planner/requests/${request.id}`)) as AiRequest;
      setRequest(updated);
      if (updated.status !== "PENDING" && pollRef.current) {
        clearInterval(pollRef.current);
      }
    }, 1500);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request?.id, request?.status]);

  async function onApply(e: FormEvent) {
    e.preventDefault();
    if (!request) return;
    setIsApplying(true);
    try {
      const trip = (await apiFetch(`/ai/planner/requests/${request.id}/apply`, {
        method: "POST",
        body: JSON.stringify({ ...applyForm, startDate: new Date(applyForm.startDate).toISOString() }),
      })) as { id: string };
      router.push(`/trips/${trip.id}/itinerary`);
    } catch {
      setError("Couldn't create the trip from this suggestion.");
      setIsApplying(false);
    }
  }

  const result = request?.resultJson;

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-1 text-2xl font-bold text-ink-900">AI Trip Planner</h1>
      <p className="mb-6 text-sm text-ink-600">
        Tell us the basics and we&apos;ll draft a day-by-day itinerary you can review and refine.
      </p>

      <Card className="mb-6 p-6">
        <form onSubmit={onGenerate} className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Destination" placeholder="Kyoto, Japan" value={form.destination} onChange={(e) => setForm((f) => ({ ...f, destination: e.target.value }))} required />
            <Field label="Days" type="number" min={1} max={30} value={form.days} onChange={(e) => setForm((f) => ({ ...f, days: e.target.value }))} required />
            <Field label="Budget" type="number" min={0} step="0.01" value={form.budget} onChange={(e) => setForm((f) => ({ ...f, budget: e.target.value }))} required />
            <Field label="Currency" value={form.currency} onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value.toUpperCase() }))} maxLength={3} required />
          </div>
          <div>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-ink-400">Interests</label>
            <div className="flex flex-wrap gap-2">
              {INTEREST_OPTIONS.map((interest) => (
                <button
                  type="button"
                  key={interest}
                  onClick={() => toggleInterest(interest)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                    interests.includes(interest) ? "bg-brand text-white" : "border border-line-strong bg-paper-1 text-ink-600"
                  }`}
                >
                  {interest}
                </button>
              ))}
            </div>
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Button type="submit" disabled={isGenerating}>
            {isGenerating ? "Generating…" : "Generate itinerary"}
          </Button>
        </form>
      </Card>

      {request?.status === "PENDING" && (
        <Card className="p-6 text-center text-sm text-ink-400">Drafting your itinerary…</Card>
      )}

      {request?.status === "FAILED" && (
        <Card className="p-6 text-sm text-red-600">{request.errorMessage ?? "Generation failed. Please try again."}</Card>
      )}

      {request?.status === "COMPLETED" && result && (
        <>
          {result.budgetWarning && (
            <Card className="mb-4 border-accent bg-accent/5 p-4 text-sm text-accent-ink">{result.budgetWarning}</Card>
          )}
          <div className="mb-6 flex flex-col gap-4">
            {result.days.map((day) => (
              <Card key={day.dayNumber} className="p-4">
                <p className="mb-2 text-sm font-bold text-ink-900">Day {day.dayNumber}</p>
                <ul className="flex flex-col gap-2">
                  {day.items.map((item, i) => (
                    <li key={i} className="rounded-lg border border-line px-3 py-2 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs tabular text-ink-400">{item.suggestedTime}</span>
                        <span className="font-mono text-xs tabular text-ink-600">{formatMoney(item.estimatedCostMinor, request.currency)}</span>
                      </div>
                      <p className="font-medium text-ink-900">{item.title}</p>
                      <p className="text-xs text-ink-600">{item.rationale}</p>
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>

          <Card className="p-6">
            <h2 className="mb-3 text-sm font-bold text-ink-900">Apply to a new trip</h2>
            <form onSubmit={onApply} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label="Trip name" value={applyForm.tripName} onChange={(e) => setApplyForm((f) => ({ ...f, tripName: e.target.value }))} required />
              <Field label="Country" value={applyForm.country} onChange={(e) => setApplyForm((f) => ({ ...f, country: e.target.value }))} required />
              <Field label="Start date" type="date" value={applyForm.startDate} onChange={(e) => setApplyForm((f) => ({ ...f, startDate: e.target.value }))} required />
              <Button type="submit" disabled={isApplying} className="sm:col-span-3">
                {isApplying ? "Creating trip…" : "Apply to new trip"}
              </Button>
            </form>
          </Card>
        </>
      )}
    </div>
  );
}
