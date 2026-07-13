"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { formatMoney } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { BudgetLine, BudgetSummary } from "@/types/api";

const CATEGORY_LABEL: Record<string, string> = {
  ACCOMMODATION: "Accommodation",
  TRANSPORTATION: "Transportation",
  MEALS: "Meals",
  ATTRACTIONS: "Attractions",
  MISCELLANEOUS: "Miscellaneous",
};

export default function BudgetPage() {
  const { tripId } = useParams<{ tripId: string }>();
  const { apiFetch } = useAuth();
  const [summary, setSummary] = useState<BudgetSummary | null>(null);
  const [lines, setLines] = useState<BudgetLine[] | null>(null);
  const [editingTotal, setEditingTotal] = useState(false);
  const [totalInput, setTotalInput] = useState("");

  function load() {
    apiFetch(`/trips/${tripId}/budget/summary`).then((d) => setSummary(d as BudgetSummary));
    apiFetch(`/trips/${tripId}/budget/lines`).then((d) => setLines(d as BudgetLine[]));
  }

  useEffect(load, [apiFetch, tripId]);

  async function saveTotal(e: FormEvent) {
    e.preventDefault();
    await apiFetch(`/trips/${tripId}/budget`, {
      method: "PATCH",
      body: JSON.stringify({ totalBudgetMinor: Math.round(Number(totalInput || 0) * 100) }),
    });
    setEditingTotal(false);
    load();
  }

  if (!summary || !lines) return <p className="text-sm text-ink-400">Loading budget…</p>;

  const maxCategory = Math.max(...summary.byCategory.map((c) => c.estimatedMinor), 1);

  return (
    <div>
      <Link href={`/trips/${tripId}`} className="mb-2 inline-block text-sm text-ink-600 hover:text-brand">
        ← Trip overview
      </Link>
      <h1 className="mb-6 text-2xl font-bold text-ink-900">Budget</h1>

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard label="Total budget" value={formatMoney(summary.totalBudgetMinor, summary.baseCurrency)} />
        <StatCard label="Estimated" value={formatMoney(summary.estimatedTotalMinor, summary.baseCurrency)} />
        <StatCard label="Actual spent" value={formatMoney(summary.actualTotalMinor, summary.baseCurrency)} />
        <StatCard
          label="Remaining"
          value={formatMoney(summary.remainingMinor, summary.baseCurrency)}
          negative={summary.remainingMinor < 0}
        />
        <StatCard label="Per person (est.)" value={formatMoney(summary.perPersonEstimatedMinor, summary.baseCurrency)} />
      </div>

      {editingTotal ? (
        <form onSubmit={saveTotal} className="mb-6 flex items-end gap-2">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold uppercase tracking-wide text-ink-400">Set total budget ($)</label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={totalInput}
              onChange={(e) => setTotalInput(e.target.value)}
              className="rounded-lg border border-line-strong bg-paper-1 px-3 py-2 text-sm"
              autoFocus
            />
          </div>
          <Button type="submit">Save</Button>
          <Button type="button" variant="ghost" onClick={() => setEditingTotal(false)}>
            Cancel
          </Button>
        </form>
      ) : (
        <button onClick={() => { setTotalInput((summary.totalBudgetMinor / 100).toString()); setEditingTotal(true); }} className="mb-6 text-sm font-semibold text-brand hover:underline">
          Set total budget
        </button>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-4 text-sm font-bold text-ink-900">Category breakdown</h2>
          <div className="flex flex-col gap-3">
            {summary.byCategory.map((c) => (
              <div key={c.category}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium text-ink-900">{CATEGORY_LABEL[c.category]}</span>
                  <span className="font-mono tabular text-ink-600">{formatMoney(c.estimatedMinor, summary.baseCurrency)}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-paper-2">
                  <div className="h-full rounded-full bg-brand" style={{ width: `${(c.estimatedMinor / maxCategory) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-400">
                <th className="px-4 py-3">Item</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3 text-right">Est.</th>
                <th className="px-4 py-3 text-right">Actual</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={`${l.source}-${l.id}`} className="border-b border-line last:border-0">
                  <td className="px-4 py-3 text-ink-900">{l.title}</td>
                  <td className="px-4 py-3 text-ink-600">{CATEGORY_LABEL[l.category]}</td>
                  <td className="px-4 py-3 text-right font-mono tabular text-ink-900">{formatMoney(l.estimatedMinor, l.currency)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular text-ink-600">
                    {l.actualMinor !== null ? formatMoney(l.actualMinor, l.currency) : "—"}
                  </td>
                </tr>
              ))}
              {lines.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-ink-400">
                    No cost items yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
      </div>
    </div>
  );
}

function StatCard({ label, value, negative }: { label: string; value: string; negative?: boolean }) {
  return (
    <Card className="p-4">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">{label}</p>
      <p className={`mt-1 font-mono text-lg font-bold tabular ${negative ? "text-red-600" : "text-ink-900"}`}>{value}</p>
    </Card>
  );
}
