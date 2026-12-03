"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { RequestPriority, RequestStatus, UserRole } from "@/db/schema";

export interface SerializedRequestListItem {
  id: number;
  unitId: number;
  unitNumber: string;
  unitAddress: string;
  description: string;
  priority: RequestPriority;
  status: RequestStatus;
  createdAt: string;
  updatedAt: string;
  assignedContractors: Array<{
    id: number;
    name: string;
    email: string;
  }>;
}

export interface UnitPickerOption {
  id: number;
  unitNumber: string;
  address: string;
}

const STATUS_BADGE: Record<RequestStatus, string> = {
  reported: "bg-slate-100 text-slate-700 ring-slate-200",
  triaged: "bg-amber-50 text-amber-800 ring-amber-200",
  scheduled: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  resolved: "bg-emerald-50 text-emerald-700 ring-emerald-200",
};

const PRIORITY_BADGE: Record<RequestPriority, string> = {
  low: "bg-slate-100 text-slate-600",
  medium: "bg-sky-50 text-sky-700",
  high: "bg-orange-50 text-orange-700",
  urgent: "bg-red-50 text-red-700",
};

export function RequestsListClient({
  initialRequests,
  unitOptions,
  viewerRole,
}: {
  initialRequests: SerializedRequestListItem[];
  unitOptions: UnitPickerOption[];
  viewerRole: UserRole;
}) {
  const router = useRouter();
  const [requests, setRequests] =
    useState<SerializedRequestListItem[]>(initialRequests);
  const [showCreate, setShowCreate] = useState(false);
  const [unitId, setUnitId] = useState<string>(
    unitOptions[0] ? String(unitOptions[0].id) : ""
  );
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<RequestPriority>("medium");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createSuccess, setCreateSuccess] = useState<string | null>(null);

  async function handleCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setCreating(true);
    setCreateError(null);
    setCreateSuccess(null);

    try {
      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          unitId: Number(unitId),
          description,
          priority,
        }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        setCreateError(payload?.error ?? "Failed to create request.");
        return;
      }

      setDescription("");
      setPriority("medium");
      setShowCreate(false);
      setCreateSuccess(
        viewerRole === "contractor"
          ? `Request #${payload.request.id} logged as Reported. A property manager will triage and assign it.`
          : `Request #${payload.request.id} created.`
      );

      const listRes = await fetch("/api/requests", { cache: "no-store" });
      if (listRes.ok) {
        const data = await listRes.json();
        setRequests(data.requests ?? []);
      }
      router.refresh();
    } catch {
      setCreateError("Network error while creating request.");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {viewerRole === "manager"
              ? "Maintenance Requests"
              : "My Assigned Requests"}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {viewerRole === "manager"
              ? "All maintenance requests across the portfolio."
              : "Unified list of maintenance requests assigned to you across all units."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowCreate((prev) => !prev);
            setCreateError(null);
          }}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
        >
          {showCreate ? "Cancel" : "+ Log Request"}
        </button>
      </div>

      {createSuccess && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {createSuccess}
        </div>
      )}

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h2 className="text-base font-semibold text-slate-900">
            Log Maintenance Request
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium uppercase text-slate-600">
                Unit
              </label>
              <select
                required
                value={unitId}
                onChange={(e) => setUnitId(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {unitOptions.map((u) => (
                  <option key={u.id} value={u.id}>
                    Unit {u.unitNumber} — {u.address}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium uppercase text-slate-600">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) =>
                  setPriority(e.target.value as RequestPriority)
                }
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-medium uppercase text-slate-600">
                Description
              </label>
              <textarea
                required
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the repair or maintenance issue..."
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {createError && (
            <p className="mt-3 rounded bg-red-50 px-3 py-2 text-sm text-red-700">
              {createError}
            </p>
          )}

          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              disabled={creating || !unitId}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
            >
              {creating ? "Creating..." : "Create Request"}
            </button>
          </div>
        </form>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Unit</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Assigned Contractors</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {requests.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-sm text-slate-500"
                  >
                    {viewerRole === "contractor"
                      ? "No maintenance requests are currently assigned to you."
                      : "No maintenance requests found."}
                  </td>
                </tr>
              ) : (
                requests.map((req) => (
                  <tr key={req.id} className="hover:bg-slate-50/60">
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
                      Unit {req.unitNumber}
                      <p className="text-xs font-normal text-slate-500">
                        {req.unitAddress}
                      </p>
                    </td>
                    <td className="max-w-md px-4 py-3 text-slate-800">
                      <Link
                        href={`/requests/${req.id}`}
                        className="font-medium text-indigo-700 hover:underline"
                      >
                        {req.description}
                      </Link>
                      <p className="text-xs text-slate-500">#{req.id}</p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                          PRIORITY_BADGE[req.priority]
                        }`}
                      >
                        {req.priority}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ring-1 ${
                          STATUS_BADGE[req.status]
                        }`}
                      >
                        {req.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {req.assignedContractors.length === 0 ? (
                        <span className="text-xs text-slate-400">
                          Unassigned
                        </span>
                      ) : (
                        req.assignedContractors.map((c) => c.name).join(", ")
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                      {new Date(req.createdAt).toLocaleDateString("en-US", {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                      })}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <Link
                        href={`/requests/${req.id}`}
                        className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        Open
                      </Link>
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

