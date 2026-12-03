"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { OverdueRentAlertItem } from "@/lib/rent";

export interface SerializedDismissedAlert extends OverdueRentAlertItem {
  dismissedAt: string;
  dismissedByName: string;
}

export interface SerializedAlertsData {
  billingMonth: string;
  gracePeriodDays: number;
  isPastGracePeriod: boolean;
  count: number;
  alerts: OverdueRentAlertItem[];
  dismissedAlerts: SerializedDismissedAlert[];
}

function formatMoney(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}

export function AlertsClient({
  initialData,
}: {
  initialData: SerializedAlertsData;
}) {
  const router = useRouter();
  const [data, setData] = useState<SerializedAlertsData>(initialData);
  const [dismissingId, setDismissingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleDismiss(unitId: number) {
    setDismissingId(unitId);
    setError(null);
    try {
      const res = await fetch("/api/alerts/dismiss", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          unitId,
          billingMonth: data.billingMonth,
        }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        setError(payload?.error ?? "Failed to dismiss alert.");
        return;
      }

      const refreshRes = await fetch("/api/alerts", { cache: "no-store" });
      if (refreshRes.ok) {
        const nextData = (await refreshRes.json()) as SerializedAlertsData;
        setData(nextData);
      }
      router.refresh();
    } catch {
      setError("Network error while dismissing alert.");
    } finally {
      setDismissingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Overdue Rent Alerts
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Active units with unpaid or underpaid rent for{" "}
            <span className="font-mono font-medium text-slate-800">
              {data.billingMonth}
            </span>{" "}
            after the {data.gracePeriodDays}-day grace period.
          </p>
        </div>

        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ${
            data.count > 0
              ? "bg-red-50 text-red-700 ring-red-200"
              : "bg-emerald-50 text-emerald-700 ring-emerald-200"
          }`}
        >
          {data.count} Active Alert{data.count === 1 ? "" : "s"}
        </span>
      </div>

      {!data.isPastGracePeriod && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Currently within the {data.gracePeriodDays}-day grace period (days 1–
          {data.gracePeriodDays} of {data.billingMonth}). Any unit still
          unmatched starting day {data.gracePeriodDays + 1} will trigger an
          overdue alert automatically.
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Active Overdue Alerts ({data.alerts.length})
          </h2>
        </div>

        {data.alerts.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-slate-500">
            No active overdue rent alerts for {data.billingMonth}.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Unit</th>
                  <th className="px-4 py-3">Tenant</th>
                  <th className="px-4 py-3 text-right">Monthly Rent</th>
                  <th className="px-4 py-3 text-right">Paid</th>
                  <th className="px-4 py-3 text-right">Shortfall</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {data.alerts.map((alert) => (
                  <tr key={alert.unitId} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      <Link
                        href={`/units/${alert.unitId}`}
                        className="text-indigo-600 hover:underline"
                      >
                        Unit {alert.unitNumber}
                      </Link>
                      <p className="text-xs font-normal text-slate-500">
                        {alert.address}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {alert.tenantName}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-900">
                      {formatMoney(alert.monthlyRentCents)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-700">
                      {formatMoney(alert.paidCents)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-red-700">
                      {formatMoney(alert.balanceCents)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700 ring-1 ring-red-200">
                        {alert.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={dismissingId === alert.unitId}
                        onClick={() => handleDismiss(alert.unitId)}
                        className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                      >
                        {dismissingId === alert.unitId
                          ? "Dismissing..."
                          : `Dismiss for ${data.billingMonth}`}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {data.dismissedAlerts.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">
            Dismissed for {data.billingMonth} ({data.dismissedAlerts.length})
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Dismissals apply only to {data.billingMonth}. If rent remains
            unmatched after the grace period in a later month, the alert
            returns automatically.
          </p>
          <ul className="mt-3 divide-y divide-slate-200 text-sm">
            {data.dismissedAlerts.map((item) => (
              <li
                key={item.unitId}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <div>
                  <Link
                    href={`/units/${item.unitId}`}
                    className="font-medium text-indigo-600 hover:underline"
                  >
                    Unit {item.unitNumber}
                  </Link>{" "}
                  <span className="text-slate-600">
                    — {item.tenantName} (shortfall{" "}
                    {formatMoney(item.balanceCents)})
                  </span>
                </div>
                <span className="text-xs text-slate-500">
                  Dismissed by {item.dismissedByName} on{" "}
                  {new Date(item.dismissedAt).toLocaleDateString("en-US")}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

