"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { DocumentType } from "@tourism-planner/shared";
import { useAuth } from "@/lib/auth-context";
import { API_URL } from "@/lib/api-client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface DocumentRow {
  id: string;
  type: DocumentType;
  createdAt: string;
}

const DOC_LABEL: Record<DocumentType, string> = {
  ITINERARY_PDF: "Itinerary PDF",
  PARTICIPANT_LIST: "Participant List",
  BUDGET_REPORT: "Budget Report",
  TRIP_SUMMARY: "Trip Summary",
};

const DOC_DESCRIPTION: Record<DocumentType, string> = {
  ITINERARY_PDF: "Full day-by-day itinerary, ready to print or share.",
  PARTICIPANT_LIST: "Roster with contact and emergency info.",
  BUDGET_REPORT: "Category totals and every cost line item.",
  TRIP_SUMMARY: "One-page overview of the trip.",
};

export default function DocumentsPage() {
  const { tripId } = useParams<{ tripId: string }>();
  const { apiFetch, getAccessToken } = useAuth();
  const [documents, setDocuments] = useState<DocumentRow[] | null>(null);
  const [generating, setGenerating] = useState<DocumentType | null>(null);

  function load() {
    apiFetch(`/trips/${tripId}/documents`).then((d) => setDocuments(d as DocumentRow[]));
  }

  useEffect(load, [apiFetch, tripId]);

  async function generate(type: DocumentType) {
    setGenerating(type);
    try {
      await apiFetch(`/trips/${tripId}/documents/generate`, { method: "POST", body: JSON.stringify({ type }) });
      load();
    } finally {
      setGenerating(null);
    }
  }

  async function download(doc: DocumentRow) {
    const token = getAccessToken();
    const res = await fetch(`${API_URL}/documents/${doc.id}/download`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: "include",
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${doc.type.toLowerCase()}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <Link href={`/trips/${tripId}`} className="mb-2 inline-block text-sm text-ink-600 hover:text-brand">
        ← Trip overview
      </Link>
      <h1 className="mb-6 text-2xl font-bold text-ink-900">Documents</h1>

      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Object.values(DocumentType).map((type) => (
          <Card key={type} className="flex flex-col p-4">
            <p className="font-semibold text-ink-900">{DOC_LABEL[type]}</p>
            <p className="mb-4 flex-1 text-xs text-ink-600">{DOC_DESCRIPTION[type]}</p>
            <Button variant="ghost" disabled={generating === type} onClick={() => generate(type)}>
              {generating === type ? "Generating…" : "Generate"}
            </Button>
          </Card>
        ))}
      </div>

      <h2 className="mb-3 text-lg font-bold text-ink-900">Generated documents</h2>
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-400">
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Generated</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {documents?.map((d) => (
              <tr key={d.id} className="border-b border-line last:border-0">
                <td className="px-4 py-3 font-medium text-ink-900">{DOC_LABEL[d.type]}</td>
                <td className="px-4 py-3 font-mono text-xs tabular text-ink-600">
                  {new Date(d.createdAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                </td>
                <td className="px-4 py-3 text-right">
                  <button onClick={() => download(d)} className="text-xs font-semibold text-brand hover:underline">
                    Download ↓
                  </button>
                </td>
              </tr>
            ))}
            {documents?.length === 0 && (
              <tr>
                <td colSpan={3} className="px-4 py-8 text-center text-ink-400">
                  No documents generated yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
