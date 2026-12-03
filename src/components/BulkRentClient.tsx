"use client";

import Link from "next/link";
import { useState } from "react";
import type {
  BulkRentReportRow,
  BulkRentRowStatus,
} from "@/app/api/rent/bulk/route";

interface ActiveUnitHint {
  unitNumber: string;
  tenantName: string;
  monthlyRentCents: number;
}

interface DraftRow {
  unitNumber: string;
  amount: string;
}

function formatMoney(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}

const STATUS_BADGE: Record<BulkRentRowStatus, string> = {
  matched: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  underpaid: "bg-amber-50 text-amber-800 ring-amber-200",
  overpaid: "bg-sky-50 text-sky-700 ring-sky-200",
  unmatched: "bg-red-50 text-red-700 ring-red-200",
};

interface BulkReportPayload {
  billingMonth: string;
  summary: {
    totalRows: number;
    matched: number;
    underpaid: number;
    overpaid: number;
    unmatched: number;
    recordedCount: number;
  };
  results: BulkRentReportRow[];
}

export function BulkRentClient({
  defaultMonth,
  activeUnits,
}: {
  defaultMonth: string;
  activeUnits: ActiveUnitHint[];
}) {
  const [billingMonth, setBillingMonth] = useState(defaultMonth);
  const [rows, setRows] = useState<DraftRow[]>([
    { unitNumber: activeUnits[0]?.unitNumber ?? "", amount: "" },
  ]);
  const [pasteText, setPasteText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<BulkReportPayload | null>(null);

  function handleParseLines() {
    setError(null);
    const lines = pasteText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      setError("Paste at least one 'unitNumber, amount' line to load.");
      return;
    }

    const parsed: DraftRow[] = [];
    for (let i = 0; i < lines.length; i++) {
      const parts = lines[i].split(/[,\t]+/).map((p) => p.trim());
      if (parts.length < 2) {
        setError(
          `Line ${i + 1} ("${lines[i]}") must have unit identifier and amount separated by comma or tab.`
        );
        return;
      }
      parsed.push({
        unitNumber: parts[0],
        amount: parts[1].replace(/[$,]/g, ""),
      });
    }

    setRows(parsed);
    setPasteText("");
  }

  function handlePrefillActiveUnits() {
    if (activeUnits.length === 0) return;
    setRows(
      activeUnits.map((u) => ({
        unitNumber: u.unitNumber,
        amount: (u.monthlyRentCents / 100).toFixed(2),
      }))
    );
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setReport(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/rent/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          billingMonth,
          rows: rows.map((r) => ({
            unitNumber: r.unitNumber,
            amountDollars: r.amount,
          })),
        }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        setError(payload?.error ?? "Failed to record bulk rent.");
        return;
      }
      setReport(payload as BulkReportPayload);
    } catch {
      setError("Network error while recording bulk rent.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href="/units"
            className="text-xs font-semibold uppercase tracking-wide text-indigo-600 hover:underline"
          >
            &larr; Back to Units
          </Link>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            Bulk Monthly Rent Recording
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Record payments for multiple units in one batch and inspect the
            per-unit classification report.
          </p>
        </div>

        <a
          href={`/api/rent/export?billingMonth=${encodeURIComponent(billingMonth)}`}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
        >
          Export Rent Roll CSV
        </a>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-900">
          Quick Paste (CSV or Comma-Separated Lines)
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          One entry per line: <code className="font-mono">unitNumber, amount</code>{" "}
          (e.g. <code className="font-mono">101, 1850</code>).
        </p>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row">
          <textarea
            rows={3}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder={"101, 1850\n103, 1200\n201, 2500\n999, 1000"}
            className="block flex-1 rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
          />
          <div className="flex flex-col gap-2 sm:w-48">
            <button
              type="button"
              onClick={handleParseLines}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
            >
              Load Pasted Lines
            </button>
            <button
              type="button"
              onClick={handlePrefillActiveUnits}
              className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              Pre-fill Active Units
            </button>
          </div>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <label className="block text-xs font-medium uppercase text-slate-600">
              Billing Month (YYYY-MM)
            </label>
            <input
              type="month"
              required
              value={billingMonth}
              onChange={(e) => setBillingMonth(e.target.value)}
              className="mt-1 block rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="button"
            onClick={() =>
              setRows((prev) => [...prev, { unitNumber: "", amount: "" }])
            }
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            + Add Row
          </button>
        </div>

        <div className="mt-4 space-y-2.5">
          {rows.map((row, idx) => (
            <div key={idx} className="grid items-center gap-3 sm:grid-cols-12">
              <span className="text-xs font-mono text-slate-400 sm:col-span-1">
                #{idx + 1}
              </span>
              <div className="sm:col-span-5">
                <input
                  required
                  value={row.unitNumber}
                  onChange={(e) =>
                    setRows((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? { ...item, unitNumber: e.target.value }
                          : item
                      )
                    )
                  }
                  placeholder="Unit number (e.g. 101)"
                  className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-4">
                <input
                  required
                  inputMode="decimal"
                  value={row.amount}
                  onChange={(e) =>
                    setRows((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, amount: e.target.value } : item
                      )
                    )
                  }
                  placeholder="Amount USD (e.g. 1850.00)"
                  className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2 text-right">
                <button
                  type="button"
                  disabled={rows.length <= 1}
                  onClick={() =>
                    setRows((prev) => prev.filter((_, i) => i !== idx))
                  }
                  className="rounded border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-red-50 hover:text-red-700 disabled:opacity-40"
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="mt-5 flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {submitting
              ? "Recording..."
              : `Record ${rows.length} Payment Row(s)`}
          </button>
        </div>
      </form>

      {report && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Bulk Rent Report ({report.billingMonth})
              </h2>
              <p className="text-xs text-slate-500">
                Recorded {report.summary.recordedCount} payment(s) across{" "}
                {report.summary.totalRows} row(s).
              </p>
            </div>

            <div className="flex flex-wrap gap-2 text-xs font-semibold">
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700 ring-1 ring-emerald-200">
                Matched: {report.summary.matched}
              </span>
              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-amber-800 ring-1 ring-amber-200">
                Underpaid: {report.summary.underpaid}
              </span>
              <span className="rounded-full bg-sky-50 px-2.5 py-1 text-sky-700 ring-1 ring-sky-200">
                Overpaid: {report.summary.overpaid}
              </span>
              <span className="rounded-full bg-red-50 px-2.5 py-1 text-red-700 ring-1 ring-red-200">
                Unmatched: {report.summary.unmatched}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Row</th>
                  <th className="px-3 py-2.5">Unit Identifier</th>
                  <th className="px-3 py-2.5">Tenant</th>
                  <th className="px-3 py-2.5 text-right">Expected Rent</th>
                  <th className="px-3 py-2.5 text-right">Received</th>
                  <th className="px-3 py-2.5">Classification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {report.results.map((r) => (
                  <tr key={r.rowNumber}>
                    <td className="px-3 py-2.5 font-mono text-xs text-slate-500">
                      #{r.rowNumber}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-slate-900">
                      {r.unitId ? (
                        <Link
                          href={`/units/${r.unitId}`}
                          className="text-indigo-600 hover:underline"
                        >
                          Unit {r.unitNumber}
                        </Link>
                      ) : (
                        r.unitNumber
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">
                      {r.tenantName ?? "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-700">
                      {r.expectedCents !== null
                        ? formatMoney(r.expectedCents)
                        : "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-900">
                      {formatMoney(r.receivedCents)}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ring-1 ${
                          STATUS_BADGE[r.status]
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

