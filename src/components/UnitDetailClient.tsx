"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { MonthlyRentSummary, RentDisplayStatus } from "@/lib/rent";

export interface SerializedPaymentRow {
  id: number;
  unitId: number;
  amountCents: number;
  billingMonth: string;
  paidAt: string;
  recordedBy: number;
  recordedByName: string;
}

export interface SerializedUnitRequestRow {
  id: number;
  unitId: number;
  description: string;
  priority: "low" | "medium" | "high" | "urgent";
  status: "reported" | "triaged" | "scheduled" | "resolved";
  createdAt: string;
  updatedAt: string;
}

export interface SerializedUnitDetail {
  unit: {
    id: number;
    unitNumber: string;
    address: string;
    monthlyRentCents: number;
    tenantName: string;
    archivedAt: string | null;
    createdAt: string;
  };
  currentMonth: string;
  gracePeriodDays: number;
  rentSummary: MonthlyRentSummary;
  payments: SerializedPaymentRow[];
  maintenanceRequests: SerializedUnitRequestRow[];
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

export function UnitDetailClient({
  initialDetail,
}: {
  initialDetail: SerializedUnitDetail;
}) {
  const router = useRouter();
  const [detail, setDetail] = useState<SerializedUnitDetail>(initialDetail);

  const [unitNumber, setUnitNumber] = useState(initialDetail.unit.unitNumber);
  const [address, setAddress] = useState(initialDetail.unit.address);
  const [tenantName, setTenantName] = useState(initialDetail.unit.tenantName);
  const [monthlyRentDollars, setMonthlyRentDollars] = useState(
    (initialDetail.unit.monthlyRentCents / 100).toFixed(2)
  );
  const [editMessage, setEditMessage] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [savingUnit, setSavingUnit] = useState(false);

  const [paymentAmount, setPaymentAmount] = useState(
    (initialDetail.unit.monthlyRentCents / 100).toFixed(2)
  );
  const [billingMonth, setBillingMonth] = useState(initialDetail.currentMonth);
  const [paymentMessage, setPaymentMessage] = useState<string | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [recordingPayment, setRecordingPayment] = useState(false);

  const [archiving, setArchiving] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  const [showNewRequest, setShowNewRequest] = useState(false);
  const [reqDescription, setReqDescription] = useState("");
  const [reqPriority, setReqPriority] = useState<
    "low" | "medium" | "high" | "urgent"
  >("medium");
  const [creatingReq, setCreatingReq] = useState(false);
  const [reqError, setReqError] = useState<string | null>(null);

  async function refreshDetail() {
    const res = await fetch(`/api/units/${detail.unit.id}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const data = (await res.json()) as SerializedUnitDetail;
      setDetail(data);
      setUnitNumber(data.unit.unitNumber);
      setAddress(data.unit.address);
      setTenantName(data.unit.tenantName);
      setMonthlyRentDollars((data.unit.monthlyRentCents / 100).toFixed(2));
    }
    router.refresh();
  }

  async function handleSaveUnit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setEditError(null);
    setEditMessage(null);
    setSavingUnit(true);

    try {
      const res = await fetch(`/api/units/${detail.unit.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          unitNumber,
          address,
          tenantName,
          monthlyRentDollars,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setEditError(data?.error ?? "Failed to save unit changes.");
        return;
      }
      await refreshDetail();
      setEditMessage("Unit details updated.");
    } catch {
      setEditError("Network error while saving unit.");
    } finally {
      setSavingUnit(false);
    }
  }

  async function handleArchiveToggle() {
    setArchiving(true);
    setArchiveError(null);
    try {
      const res = await fetch(`/api/units/${detail.unit.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ archived: detail.unit.archivedAt === null }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setArchiveError(data?.error ?? "Failed to update archive status.");
        return;
      }
      await refreshDetail();
    } catch {
      setArchiveError("Network error while updating archive state.");
    } finally {
      setArchiving(false);
    }
  }

  async function handleRecordPayment(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPaymentError(null);
    setPaymentMessage(null);
    setRecordingPayment(true);

    try {
      const res = await fetch(`/api/units/${detail.unit.id}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountDollars: paymentAmount,
          billingMonth,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setPaymentError(data?.error ?? "Failed to record rent payment.");
        return;
      }
      await refreshDetail();
      setPaymentMessage(`Payment recorded for ${billingMonth}.`);
    } catch {
      setPaymentError("Network error while recording payment.");
    } finally {
      setRecordingPayment(false);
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
          <div className="mt-1 flex items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-900">
              Unit {detail.unit.unitNumber}
            </h1>
            {detail.unit.archivedAt && (
              <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                Archived
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-600">
            {detail.unit.address} · Tenant:{" "}
            <span className="font-medium text-slate-800">
              {detail.unit.tenantName}
            </span>
          </p>
        </div>

        <button
          type="button"
          disabled={archiving}
          onClick={handleArchiveToggle}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition disabled:opacity-60 ${
            detail.unit.archivedAt
              ? "bg-emerald-600 text-white hover:bg-emerald-500"
              : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
          }`}
        >
          {archiving
            ? "Updating..."
            : detail.unit.archivedAt
              ? "Restore Unit"
              : "Archive Unit"}
        </button>
      </div>

      {archiveError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
          {archiveError}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium uppercase text-slate-500">
            Monthly Rent
          </p>
          <p className="mt-1 font-mono text-xl font-bold text-slate-900">
            {formatMoney(detail.unit.monthlyRentCents)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium uppercase text-slate-500">
            Paid ({detail.currentMonth})
          </p>
          <p className="mt-1 font-mono text-xl font-bold text-slate-900">
            {formatMoney(detail.rentSummary.paidCents)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium uppercase text-slate-500">
            Remaining Balance
          </p>
          <p className="mt-1 font-mono text-xl font-bold text-slate-900">
            {formatMoney(detail.rentSummary.balanceCents)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium uppercase text-slate-500">
            Current Status
          </p>
          <span
            className={`mt-2 inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${
              STATUS_BADGE_CLASSES[detail.rentSummary.displayStatus]
            }`}
          >
            {detail.rentSummary.label}
          </span>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleSaveUnit}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h2 className="text-base font-semibold text-slate-900">
            Edit Unit Details
          </h2>
          <div className="mt-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium uppercase text-slate-600">
                  Unit Number
                </label>
                <input
                  required
                  value={unitNumber}
                  onChange={(e) => setUnitNumber(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium uppercase text-slate-600">
                  Monthly Rent (USD)
                </label>
                <input
                  required
                  inputMode="decimal"
                  value={monthlyRentDollars}
                  onChange={(e) => setMonthlyRentDollars(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium uppercase text-slate-600">
                Address
              </label>
              <input
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium uppercase text-slate-600">
                Current Tenant Name
              </label>
              <input
                required
                value={tenantName}
                onChange={(e) => setTenantName(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {editError && (
            <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {editError}
            </p>
          )}
          {editMessage && (
            <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
              {editMessage}
            </p>
          )}

          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              disabled={savingUnit}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {savingUnit ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>

        <form
          onSubmit={handleRecordPayment}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h2 className="text-base font-semibold text-slate-900">
            Record Rent Payment
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Due on the 1st of the billing month ({detail.gracePeriodDays}-day
            grace period).
          </p>
          <div className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-medium uppercase text-slate-600">
                Billing Month (YYYY-MM)
              </label>
              <input
                type="month"
                required
                value={billingMonth}
                onChange={(e) => setBillingMonth(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium uppercase text-slate-600">
                Amount Received (USD)
              </label>
              <input
                required
                inputMode="decimal"
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
                placeholder="e.g. 1850.00"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {paymentError && (
            <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {paymentError}
            </p>
          )}
          {paymentMessage && (
            <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
              {paymentMessage}
            </p>
          )}

          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              disabled={recordingPayment}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
            >
              {recordingPayment ? "Recording..." : "Record Payment"}
            </button>
          </div>
        </form>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Rent Payment History ({detail.payments.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Billing Month</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Paid At</th>
                <th className="px-4 py-3">Recorded By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {detail.payments.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-8 text-center text-sm text-slate-500"
                  >
                    No payments recorded yet for this unit.
                  </td>
                </tr>
              ) : (
                detail.payments.map((payment) => (
                  <tr key={payment.id}>
                    <td className="px-4 py-3 font-mono font-medium text-slate-900">
                      {payment.billingMonth}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-900">
                      {formatMoney(payment.amountCents)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {new Date(payment.paidAt).toLocaleDateString("en-US", {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                      })}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {payment.recordedByName}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Maintenance Requests ({detail.maintenanceRequests.length})
          </h2>
          <button
            type="button"
            onClick={() => {
              setShowNewRequest((prev) => !prev);
              setReqError(null);
            }}
            className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            {showNewRequest ? "Cancel" : "+ Log Request"}
          </button>
        </div>

        {showNewRequest && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setCreatingReq(true);
              setReqError(null);
              try {
                const res = await fetch("/api/requests", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    unitId: detail.unit.id,
                    description: reqDescription,
                    priority: reqPriority,
                  }),
                });
                const payload = await res.json().catch(() => null);
                if (!res.ok) {
                  setReqError(payload?.error ?? "Failed to create request.");
                  return;
                }
                setReqDescription("");
                setReqPriority("medium");
                setShowNewRequest(false);
                await refreshDetail();
              } catch {
                setReqError("Network error while creating request.");
              } finally {
                setCreatingReq(false);
              }
            }}
            className="border-b border-slate-200 bg-slate-50 px-5 py-4"
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium uppercase text-slate-600">
                  Issue Description
                </label>
                <input
                  required
                  value={reqDescription}
                  onChange={(e) => setReqDescription(e.target.value)}
                  placeholder="Describe the maintenance issue..."
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium uppercase text-slate-600">
                  Priority
                </label>
                <select
                  value={reqPriority}
                  onChange={(e) =>
                    setReqPriority(
                      e.target.value as "low" | "medium" | "high" | "urgent"
                    )
                  }
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
            </div>
            {reqError && (
              <p className="mt-2 rounded bg-red-50 px-3 py-1.5 text-sm text-red-700">
                {reqError}
              </p>
            )}
            <div className="mt-3 flex justify-end">
              <button
                type="submit"
                disabled={creatingReq}
                className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
              >
                {creatingReq ? "Creating..." : "Create Request"}
              </button>
            </div>
          </form>
        )}

        <div className="divide-y divide-slate-200">
          {detail.maintenanceRequests.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-slate-500">
              No maintenance requests logged for this unit yet.
            </p>
          ) : (
            detail.maintenanceRequests.map((req) => (
              <Link
                key={req.id}
                href={`/requests/${req.id}`}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition hover:bg-slate-50"
              >
                <div>
                  <p className="text-sm font-medium text-indigo-700 hover:underline">
                    {req.description}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Request #{req.id} · Created{" "}
                    {new Date(req.createdAt).toLocaleDateString("en-US", {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                    })}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs font-semibold capitalize">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700">
                    {req.priority}
                  </span>
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-indigo-700">
                    {req.status}
                  </span>
                </div>
              </Link>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

