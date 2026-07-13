"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ITINERARY_TYPE_COLOR, ItineraryItemType, BudgetCategory } from "@tourism-planner/shared";
import { useAuth } from "@/lib/auth-context";
import { useItinerarySocket } from "@/hooks/use-itinerary-socket";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { ItineraryDay, ItineraryItem } from "@/types/api";

const TYPE_TO_CATEGORY: Record<string, BudgetCategory> = {
  TRAVEL: BudgetCategory.TRANSPORTATION,
  MEAL: BudgetCategory.MEALS,
  ACCOMMODATION: BudgetCategory.ACCOMMODATION,
  ATTRACTION: BudgetCategory.ATTRACTIONS,
  ACTIVITY: BudgetCategory.ATTRACTIONS,
  SHOPPING: BudgetCategory.MISCELLANEOUS,
  ENTERTAINMENT: BudgetCategory.MISCELLANEOUS,
  NOTE: BudgetCategory.MISCELLANEOUS,
  CUSTOM: BudgetCategory.MISCELLANEOUS,
};

function sortDayItems(day: ItineraryDay): ItineraryDay {
  return {
    ...day,
    items: [...day.items].sort(
      (a, b) => new Date(a.startDateTime).getTime() - new Date(b.startDateTime).getTime() || a.sortOrder - b.sortOrder,
    ),
  };
}

function timeLabel(iso: string) {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false });
}

export default function ItineraryBuilderPage() {
  const { tripId } = useParams<{ tripId: string }>();
  const { apiFetch, getAccessToken } = useAuth();
  const [days, setDays] = useState<ItineraryDay[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [addFormDayId, setAddFormDayId] = useState<string | null>(null);

  useEffect(() => {
    apiFetch(`/trips/${tripId}/itinerary`)
      .then((data) => setDays((data as ItineraryDay[]).map(sortDayItems)))
      .catch(() => setError("Couldn't load the itinerary."));
  }, [apiFetch, tripId]);

  useItinerarySocket(tripId, getAccessToken(), {
    onCreated: (item) =>
      setDays((prev) =>
        prev?.map((d) => (d.id === item.dayId && !d.items.some((i) => i.id === item.id) ? sortDayItems({ ...d, items: [...d.items, item] }) : d)) ?? prev,
      ),
    onUpdated: (item) =>
      setDays(
        (prev) =>
          prev?.map((d) => {
            const withoutItem = d.items.filter((i) => i.id !== item.id);
            const belongsHere = d.id === item.dayId;
            return sortDayItems({ ...d, items: belongsHere ? [...withoutItem, item] : withoutItem });
          }) ?? prev,
      ),
    onDeleted: ({ id }) => setDays((prev) => prev?.map((d) => ({ ...d, items: d.items.filter((i) => i.id !== id) })) ?? prev),
  });

  const selectedItem = useMemo(
    () => days?.flatMap((d) => d.items).find((i) => i.id === selectedItemId) ?? null,
    [days, selectedItemId],
  );

  async function createItem(dayId: string, values: { title: string; type: ItineraryItemType; startTime: string; endTime: string; cost: string; location: string }) {
    const day = days?.find((d) => d.id === dayId);
    if (!day) return;
    const date = day.date.slice(0, 10);
    const item = (await apiFetch(`/trips/${tripId}/itinerary/items`, {
      method: "POST",
      body: JSON.stringify({
        dayId,
        type: values.type,
        budgetCategory: TYPE_TO_CATEGORY[values.type],
        title: values.title,
        startDateTime: new Date(`${date}T${values.startTime}:00`).toISOString(),
        endDateTime: new Date(`${date}T${values.endTime}:00`).toISOString(),
        estimatedCostMinor: Math.round(Number(values.cost || 0) * 100),
        currency: "USD",
        location: values.location || undefined,
      }),
    })) as ItineraryItem;
    setDays((prev) => prev?.map((d) => (d.id === dayId ? sortDayItems({ ...d, items: [...d.items.filter((i) => i.id !== item.id), item] }) : d)) ?? prev);
    setAddFormDayId(null);
  }

  async function deleteItem(itemId: string) {
    await apiFetch(`/trips/${tripId}/itinerary/items/${itemId}`, { method: "DELETE" });
    setDays((prev) => prev?.map((d) => ({ ...d, items: d.items.filter((i) => i.id !== itemId) })) ?? prev);
    setSelectedItemId(null);
  }

  async function duplicateItem(itemId: string) {
    const item = (await apiFetch(`/trips/${tripId}/itinerary/items/${itemId}/duplicate`, { method: "POST" })) as ItineraryItem;
    setDays((prev) => prev?.map((d) => (d.id === item.dayId ? sortDayItems({ ...d, items: [...d.items, item] }) : d)) ?? prev);
  }

  async function updateStatus(itemId: string, status: string) {
    const item = (await apiFetch(`/trips/${tripId}/itinerary/items/${itemId}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    })) as ItineraryItem;
    setDays((prev) => prev?.map((d) => (d.id === item.dayId ? sortDayItems({ ...d, items: d.items.map((i) => (i.id === item.id ? item : i)) }) : d)) ?? prev);
  }

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!days) return <p className="text-sm text-ink-400">Loading itinerary…</p>;

  return (
    <div>
      <Link href={`/trips/${tripId}`} className="mb-2 inline-block text-sm text-ink-600 hover:text-brand">
        ← Trip overview
      </Link>
      <h1 className="mb-4 text-2xl font-bold text-ink-900">Itinerary</h1>

      <div className="flex gap-6">
        <div className="flex flex-1 gap-4 overflow-x-auto pb-4">
          {days.map((day, idx) => (
            <div key={day.id} className="w-64 flex-shrink-0">
              <div className="mb-2 rounded-lg border border-line bg-paper-1 px-3 py-2">
                <p className="text-[10px] font-bold uppercase tracking-wide text-ink-400">Day {idx + 1}</p>
                <p className="text-sm font-bold text-ink-900">
                  {new Date(day.date).toLocaleDateString("en-US", { month: "short", day: "numeric", weekday: "short" })}
                </p>
              </div>

              <div className="flex flex-col gap-2">
                {day.items.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setSelectedItemId(item.id)}
                    className={`flex gap-2 rounded-lg border bg-paper-1 p-2 text-left shadow-sm hover:border-line-strong ${selectedItemId === item.id ? "border-brand ring-1 ring-brand" : "border-line"}`}
                  >
                    <span className="pt-0.5 font-mono text-[10px] tabular text-ink-400">{timeLabel(item.startDateTime)}</span>
                    <span
                      className="mt-0.5 w-[3px] flex-shrink-0 rounded"
                      style={{ backgroundColor: ITINERARY_TYPE_COLOR[item.type] }}
                    />
                    <span className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-ink-900">{item.title}</p>
                      <p className="truncate text-[11px] text-ink-600">{item.location ?? "—"}</p>
                    </span>
                  </button>
                ))}

                {addFormDayId === day.id ? (
                  <QuickAddForm onCancel={() => setAddFormDayId(null)} onSubmit={(values) => createItem(day.id, values)} />
                ) : (
                  <button
                    onClick={() => setAddFormDayId(day.id)}
                    className="rounded-lg border border-dashed border-line-strong px-2 py-2 text-xs font-semibold text-ink-400 hover:border-brand hover:text-brand"
                  >
                    + Add activity
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {selectedItem && (
          <Card className="w-72 flex-shrink-0 self-start p-4">
            <div className="mb-3 flex items-start justify-between">
              <h2 className="text-sm font-bold text-ink-900">{selectedItem.title}</h2>
              <button onClick={() => setSelectedItemId(null)} className="text-xs text-ink-400 hover:text-ink-900">
                Close ✕
              </button>
            </div>
            <dl className="flex flex-col gap-2 text-xs">
              <Detail label="Type" value={selectedItem.type} />
              <div>
                <dt className="mb-1 font-semibold uppercase tracking-wide text-ink-400">Status</dt>
                <select
                  value={selectedItem.status}
                  onChange={(e) => updateStatus(selectedItem.id, e.target.value)}
                  className="w-full rounded-md border border-line-strong bg-paper-1 px-2 py-1 text-xs"
                >
                  {["PLANNED", "CONFIRMED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "SKIPPED"].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <Detail label="Location" value={selectedItem.location ?? "—"} />
              <Detail label="Estimated cost" value={`$${(selectedItem.estimatedCostMinor / 100).toFixed(2)}`} mono />
              <Detail label="Notes" value={selectedItem.notes ?? "—"} />
            </dl>
            <div className="mt-4 flex gap-2">
              <Button variant="ghost" className="flex-1 text-xs" onClick={() => duplicateItem(selectedItem.id)}>
                Duplicate
              </Button>
              <Button variant="danger" className="flex-1 text-xs" onClick={() => deleteItem(selectedItem.id)}>
                Delete
              </Button>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}

function Detail({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="font-semibold uppercase tracking-wide text-ink-400">{label}</dt>
      <dd className={mono ? "font-mono tabular text-ink-900" : "text-ink-900"}>{value}</dd>
    </div>
  );
}

function QuickAddForm({
  onSubmit,
  onCancel,
}: {
  onSubmit: (values: { title: string; type: ItineraryItemType; startTime: string; endTime: string; cost: string; location: string }) => void;
  onCancel: () => void;
}) {
  const [values, setValues] = useState<{
    title: string;
    type: ItineraryItemType;
    startTime: string;
    endTime: string;
    cost: string;
    location: string;
  }>({
    title: "",
    type: ItineraryItemType.ACTIVITY,
    startTime: "09:00",
    endTime: "10:00",
    cost: "",
    location: "",
  });

  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-line-strong bg-paper-1 p-2">
      <input
        autoFocus
        placeholder="Activity title"
        value={values.title}
        onChange={(e) => setValues((v) => ({ ...v, title: e.target.value }))}
        className="rounded border border-line px-2 py-1 text-xs"
      />
      <select
        value={values.type}
        onChange={(e) => setValues((v) => ({ ...v, type: e.target.value as ItineraryItemType }))}
        className="rounded border border-line px-2 py-1 text-xs"
      >
        {Object.values(ItineraryItemType).map((t) => (
          <option key={t} value={t}>
            {t}
          </option>
        ))}
      </select>
      <div className="flex gap-1">
        <input type="time" value={values.startTime} onChange={(e) => setValues((v) => ({ ...v, startTime: e.target.value }))} className="w-1/2 rounded border border-line px-1.5 py-1 text-xs" />
        <input type="time" value={values.endTime} onChange={(e) => setValues((v) => ({ ...v, endTime: e.target.value }))} className="w-1/2 rounded border border-line px-1.5 py-1 text-xs" />
      </div>
      <input
        placeholder="Location (optional)"
        value={values.location}
        onChange={(e) => setValues((v) => ({ ...v, location: e.target.value }))}
        className="rounded border border-line px-2 py-1 text-xs"
      />
      <input
        type="number"
        min={0}
        step="0.01"
        placeholder="Estimated cost ($)"
        value={values.cost}
        onChange={(e) => setValues((v) => ({ ...v, cost: e.target.value }))}
        className="rounded border border-line px-2 py-1 text-xs"
      />
      <div className="flex gap-1.5">
        <Button className="flex-1 py-1 text-xs" disabled={!values.title} onClick={() => onSubmit(values)}>
          Add
        </Button>
        <Button variant="ghost" className="flex-1 py-1 text-xs" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
