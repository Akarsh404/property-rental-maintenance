"use client";

import Link from "next/link";
import { useState } from "react";
import type { MonthlyRentSummary, RentDisplayStatus } from "@/lib/rent";

export interface SerializedUnitRow {
  id: number;
  unitNumber: string;
  address: string;
  monthlyRentCents: number;
  tenantName: string;
  archivedAt: string | null;
  createdAt: string;
  rentSummary: MonthlyRentSummary;
}

function formatMoney(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}

const STATUS_BADGE_CLASSES: Record<RentDisplayStatus, string> = {
  paid: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  overpaid: "bg-sky-50 text-sky-700 ring-sky-200",
  overdue: "bg-red-50 text-red-700 ring-red-200",
  underpaid_grace: "bg-amber-50 text-amber-800 ring-amber-200",
  due_grace: "bg-slate-100 text-slate-700 ring-slate-200",
};

interface UnitsPortfolioClientProps {
  initialBillingMonth: string;
  gracePeriodDays: number;
  initialUnits: SerializedUnitRow[];
}

export function UnitsPortfolioClient({
  initialBillingMonth,
  gracePeriodDays,
  initialUnits,
}: UnitsPortfolioClientProps) {
  const [view, setView] = useState<"active" | "archived" | "all">("active");
  const [unitsList, setUnitsList] = useState<SerializedUnitRow[]>(initialUnits);
  const [billingMonth, setBillingMonth] = useState(initialBillingMonth);
  const [loading, setLoading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);

  const [unitNumber, setUnitNumber] = useState("");
  const [address, setAddress] = useState("");
  const [monthlyRentDollars, setMonthlyRentDollars] = useState("");
  const [tenantName, setTenantName] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  async function fetchUnits(nextView: "active" | "archived" | "all") {
    setLoading(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/units?view=${nextView}`, {
        cache: "no-store",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setActionError(data?.error ?? "Failed to load units.");
        return;
      }
      setUnitsList(data.units ?? []);
      if (data.billingMonth) {
        setBillingMonth(data.billingMonth);
      }
    } catch {
      setActionError("Network error while fetching units.");
    } finally {
      setLoading(false);
    }
  }

  async function handleViewChange(nextView: "active" | "archived" | "all") {
    setView(nextView);
    await fetchUnits(nextView);
  }

  async function handleCreateUnit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    setCreating(true);

    try {
      const res = await fetch("/api/units", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          unitNumber,
          address,
          monthlyRentDollars,
          tenantName,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setFormError(data?.error ?? "Failed to create unit.");
        return;
      }

      setUnitNumber("");
      setAddress("");
      setMonthlyRentDollars("");
      setTenantName("");
      setShowCreate(false);
      await fetchUnits(view);
    } catch {
      setFormError("Network error while creating unit.");
    } finally {
      setCreating(false);
    }
  }

  async function handleArchiveToggle(unit: SerializedUnitRow) {
    setTogglingId(unit.id);
    setActionError(null);
    try {
      const res = await fetch(`/api/units/${unit.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ archived: unit.archivedAt === null }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setActionError(data?.error ?? "Failed to update archive status.");
        return;
      }
      await fetchUnits(view);
    } catch {
      setActionError("Network error while updating unit.");
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Portfolio Units</h1>
          <p className="mt-1 text-sm text-slate-600">
            Billing month{" "}
            <span className="font-mono font-medium text-slate-800">
              {billingMonth}
            </span>{" "}
            · Rent due on the 1st ({gracePeriodDays}-day grace period; overdue
            from day {gracePeriodDays + 1}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/rent/export?billingMonth=${encodeURIComponent(billingMonth)}`}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            Export CSV
          </a>
          <Link
            href="/units/bulk"
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            Bulk Record Rent
          </Link>
          <button
            type="button"
            onClick={() => {
              setShowCreate((prev) => !prev);
              setFormError(null);
            }}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            {showCreate ? "Cancel" : "+ New Unit"}
          </button>
        </div>
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreateUnit}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h2 className="text-base font-semibold text-slate-900">
            Add Rental Unit
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="new-unit-number"
                className="block text-xs font-medium uppercase tracking-wide text-slate-600"
              >
                Unit Number
              </label>
              <input
                id="new-unit-number"
                required
                value={unitNumber}
                onChange={(e) => setUnitNumber(e.target.value)}
                placeholder="e.g. 205"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="new-tenant-name"
                className="block text-xs font-medium uppercase tracking-wide text-slate-600"
              >
                Current Tenant
              </label>
              <input
                id="new-tenant-name"
                required
                value={tenantName}
                onChange={(e) => setTenantName(e.target.value)}
                placeholder="e.g. Taylor Brooks"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="new-address"
                className="block text-xs font-medium uppercase tracking-wide text-slate-600"
              >
                Property Address
              </label>
              <input
                id="new-address"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="e.g. 88 Oak St, Unit 205"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="new-rent"
                className="block text-xs font-medium uppercase tracking-wide text-slate-600"
              >
                Monthly Rent (USD)
              </label>
              <input
                id="new-rent"
                required
                inputMode="decimal"
                value={monthlyRentDollars}
                onChange={(e) => setMonthlyRentDollars(e.target.value)}
                placeholder="e.g. 1950.00"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          {formError && (
            <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {formError}
            </p>
          )}

          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              disabled={creating}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-60"
            >
              {creating ? "Creating..." : "Create Unit"}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
          {(["active", "archived", "all"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => handleViewChange(tab)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize transition ${
                view === tab
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <span className="text-xs text-slate-500">
          {loading ? "Refreshing..." : `${unitsList.length} unit(s)`}
        </span>
      </div>

      {actionError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {actionError}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Unit</th>
                <th className="px-4 py-3">Address</th>
                <th className="px-4 py-3">Tenant</th>
                <th className="px-4 py-3 text-right">Monthly Rent</th>
                <th className="px-4 py-3 text-right">Paid ({billingMonth})</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {unitsList.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-sm text-slate-500"
                  >
                    No units in this view.
                  </td>
                </tr>
              ) : (
                unitsList.map((unit) => (
                  <tr key={unit.id} className="hover:bg-slate-50/60">
                    <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-900">
                      <Link
                        href={`/units/${unit.id}`}
                        className="text-indigo-600 hover:underline"
                      >
                        Unit {unit.unitNumber}
                      </Link>
                      {unit.archivedAt && (
                        <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                          Archived
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{unit.address}</td>
                    <td className="px-4 py-3 text-slate-700">
                      {unit.tenantName}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-slate-900">
                      {formatMoney(unit.monthlyRentCents)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-slate-700">
                      {formatMoney(unit.rentSummary.paidCents)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${
                          STATUS_BADGE_CLASSES[unit.rentSummary.displayStatus]
                        }`}
                      >
                        {unit.rentSummary.label}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Link
                          href={`/units/${unit.id}`}
                          className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          Manage
                        </Link>
                        <button
                          type="button"
                          disabled={togglingId === unit.id}
                          onClick={() => handleArchiveToggle(unit)}
                          className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                        >
                          {togglingId === unit.id
                            ? "..."
                            : unit.archivedAt
                              ? "Restore"
                              : "Archive"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

