import type { Trip } from "@prisma/client";
import { drawFooter, drawHeader, drawSectionTitle, INK, MUTED } from "./pdf-renderer";
import { formatMoneyDisplay } from "../../../common/utils/money";

interface CategoryTotal {
  category: string;
  estimatedMinor: number;
  actualMinor: number;
}

interface BudgetSummary {
  baseCurrency: string;
  totalBudgetMinor: number;
  estimatedTotalMinor: number;
  actualTotalMinor: number;
  remainingMinor: number;
  perPersonEstimatedMinor: number;
  byCategory: CategoryTotal[];
}

interface BudgetLine {
  title: string;
  category: string;
  estimatedMinor: number;
  actualMinor: number | null;
  currency: string;
}

export function buildBudgetReportPdf(doc: PDFKit.PDFDocument, trip: Trip, summary: BudgetSummary, lines: BudgetLine[]) {
  drawHeader(doc, "Budget Report", trip.name);
  const c = summary.baseCurrency;

  drawSectionTitle(doc, "Summary");
  const rows: [string, string][] = [
    ["Total budget", formatMoneyDisplay(summary.totalBudgetMinor, c)],
    ["Estimated total", formatMoneyDisplay(summary.estimatedTotalMinor, c)],
    ["Actual spent", formatMoneyDisplay(summary.actualTotalMinor, c)],
    ["Remaining", formatMoneyDisplay(summary.remainingMinor, c)],
    ["Per person (estimated)", formatMoneyDisplay(summary.perPersonEstimatedMinor, c)],
  ];
  for (const [label, value] of rows) {
    doc.fillColor(MUTED).fontSize(10).font("Helvetica").text(label, { continued: true, width: 220 });
    doc.fillColor(INK).font("Helvetica-Bold").text(`  ${value}`);
  }

  drawSectionTitle(doc, "By category");
  for (const cat of summary.byCategory) {
    doc.fillColor(INK).fontSize(10).font("Helvetica-Bold").text(cat.category, { continued: true, width: 200 });
    doc
      .fillColor(MUTED)
      .font("Helvetica")
      .text(`  est. ${formatMoneyDisplay(cat.estimatedMinor, c)} · actual ${formatMoneyDisplay(cat.actualMinor, c)}`);
  }

  drawSectionTitle(doc, "Line items");
  for (const line of lines) {
    doc.fillColor(INK).fontSize(9).font("Helvetica-Bold").text(line.title, { continued: true, width: 260 });
    doc
      .fillColor(MUTED)
      .font("Helvetica")
      .text(`  ${line.category} · est. ${formatMoneyDisplay(line.estimatedMinor, line.currency)}${line.actualMinor !== null ? ` · actual ${formatMoneyDisplay(line.actualMinor, line.currency)}` : ""}`);
  }

  drawFooter(doc);
}
