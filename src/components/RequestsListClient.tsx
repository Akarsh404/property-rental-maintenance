"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { RequestPriority, RequestStatus, UserRole } from "@/db/schema";
import type {
  RequestListQuery,
  RequestSortField,
  SortDirection,
} from "@/lib/audit";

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
  archived: boolean;
}

export interface ContractorFilterOption {
  id: number;
  name: string;
  email: string;
}

export interface PaginatedRequestsData {
  requests: SerializedRequestListItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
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

function buildQueryString(query: RequestListQuery): string {
  const params = new URLSearchParams();
  if (query.search.trim()) params.set("search", query.search.trim());
  if (query.unitId !== null) params.set("unitId", String(query.unitId));
  if (query.status !== null) params.set("status", query.status);
  if (query.contractorId !== null)
    params.set("contractorId", String(query.contractorId));
  if (query.priority !== null) params.set("priority", query.priority);
  if (query.sortBy !== "created_at") params.set("sortBy", query.sortBy);
  if (query.sortDir !== "desc") params.set("sortDir", query.sortDir);
  if (query.page !== 1) params.set("page", String(query.page));
  if (query.pageSize !== 10) params.set("pageSize", String(query.pageSize));
  return params.toString();
}

function buildApiQueryString(query: RequestListQuery): string {
  const params = new URLSearchParams();
  if (query.search.trim()) params.set("search", query.search.trim());
  if (query.unitId !== null) params.set("unitId", String(query.unitId));
  if (query.status !== null) params.set("status", query.status);
  if (query.contractorId !== null)
    params.set("contractorId", String(query.contractorId));
  if (query.priority !== null) params.set("priority", query.priority);
  params.set("sortBy", query.sortBy);
  params.set("sortDir", query.sortDir);
  params.set("page", String(query.page));
  params.set("pageSize", String(query.pageSize));
  return params.toString();
}

export function RequestsListClient({
  initialData,
  initialQuery,
  unitOptions,
  contractorOptions,
  viewerRole,
}: {
  initialData: PaginatedRequestsData;
  initialQuery: RequestListQuery;
  unitOptions: UnitPickerOption[];
  contractorOptions: ContractorFilterOption[];
  viewerRole: UserRole;
}) {
  const router = useRouter();
  const [data, setData] = useState<PaginatedRequestsData>(initialData);
  const [query, setQuery] = useState<RequestListQuery>(initialQuery);
  const [searchInput, setSearchInput] = useState(initialQuery.search);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const activeUnits = unitOptions.filter((u) => !u.archived);
  const [showCreate, setShowCreate] = useState(false);
  const [createUnitId, setCreateUnitId] = useState<string>(
    activeUnits[0] ? String(activeUnits[0].id) : ""
  );
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<RequestPriority>("medium");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createSuccess, setCreateSuccess] = useState<string | null>(null);

  const isFirstRender = useRef(true);

  async function runServerQuery(nextQuery: RequestListQuery) {
    setLoading(true);
    setFetchError(null);
    const apiQs = buildApiQueryString(nextQuery);
    const urlQs = buildQueryString(nextQuery);
    window.history.replaceState(
      null,
      "",
      urlQs ? `/requests?${urlQs}` : "/requests"
    );

    try {
      const res = await fetch(`/api/requests?${apiQs}`, {
        cache: "no-store",
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        setFetchError(payload?.error ?? "Failed to fetch requests.");
        return;
      }
      setData(payload as PaginatedRequestsData);
    } catch {
      setFetchError("Network error while loading requests.");
    } finally {
      setLoading(false);
    }
  }

  function updateQuery(patch: Partial<RequestListQuery>) {
    const nextQuery: RequestListQuery = {
      ...query,
      ...patch,
      page: patch.page !== undefined ? patch.page : 1,
    };
    setQuery(nextQuery);
    void runServerQuery(nextQuery);
  }

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    const timer = setTimeout(() => {
      if (searchInput.trim() === query.search) return;
      const nextQuery: RequestListQuery = {
        ...query,
        search: searchInput.trim(),
        page: 1,
      };
      setQuery(nextQuery);
      void runServerQuery(nextQuery);
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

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
          unitId: Number(createUnitId),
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

      await runServerQuery(query);
      router.refresh();
    } catch {
      setCreateError("Network error while creating request.");
    } finally {
      setCreating(false);
    }
  }

  const hasFilters =
    query.search.length > 0 ||
    query.unitId !== null ||
    query.status !== null ||
    query.contractorId !== null ||
    query.priority !== null;

  const startRow =
    data.totalCount === 0 ? 0 : (data.page - 1) * data.pageSize + 1;
  const endRow = Math.min(data.page * data.pageSize, data.totalCount);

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
              ? "Server-side search, filtering, sorting, and pagination across all units."
              : "Server-filtered unified list of maintenance requests assigned to you."}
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
                value={createUnitId}
                onChange={(e) => setCreateUnitId(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {activeUnits.map((u) => (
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
              disabled={creating || !createUnitId}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
            >
              {creating ? "Creating..." : "Create Request"}
            </button>
          </div>
        </form>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Search Description
            </label>
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search keywords (e.g. kitchen, drain)..."
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Unit
            </label>
            <select
              value={query.unitId ?? ""}
              onChange={(e) =>
                updateQuery({
                  unitId: e.target.value ? Number(e.target.value) : null,
                })
              }
              className="mt-1 block w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
            >
              <option value="">All units</option>
              {unitOptions.map((u) => (
                <option key={u.id} value={u.id}>
                  Unit {u.unitNumber}
                  {u.archived ? " (Archived)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Status
            </label>
            <select
              value={query.status ?? ""}
              onChange={(e) =>
                updateQuery({
                  status: e.target.value
                    ? (e.target.value as RequestStatus)
                    : null,
                })
              }
              className="mt-1 block w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
            >
              <option value="">All statuses</option>
              <option value="reported">Reported</option>
              <option value="triaged">Triaged</option>
              <option value="scheduled">Scheduled</option>
              <option value="resolved">Resolved</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Priority
            </label>
            <select
              value={query.priority ?? ""}
              onChange={(e) =>
                updateQuery({
                  priority: e.target.value
                    ? (e.target.value as RequestPriority)
                    : null,
                })
              }
              className="mt-1 block w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
            >
              <option value="">All priorities</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>

          {viewerRole === "manager" && (
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Contractor
              </label>
              <select
                value={query.contractorId ?? ""}
                onChange={(e) =>
                  updateQuery({
                    contractorId: e.target.value
                      ? Number(e.target.value)
                      : null,
                  })
                }
                className="mt-1 block w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
              >
                <option value="">All contractors</option>
                {contractorOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
              Sort by
              <select
                value={query.sortBy}
                onChange={(e) =>
                  updateQuery({ sortBy: e.target.value as RequestSortField })
                }
                className="rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-900"
              >
                <option value="created_at">Created Date</option>
                <option value="priority">Priority</option>
                <option value="status">Status</option>
              </select>
            </label>

            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
              Order
              <select
                value={query.sortDir}
                onChange={(e) =>
                  updateQuery({ sortDir: e.target.value as SortDirection })
                }
                className="rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-900"
              >
                <option value="desc">Descending</option>
                <option value="asc">Ascending</option>
              </select>
            </label>

            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
              Per page
              <select
                value={query.pageSize}
                onChange={(e) =>
                  updateQuery({ pageSize: Number(e.target.value), page: 1 })
                }
                className="rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-900"
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={20}>20</option>
              </select>
            </label>

            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  const resetQuery: RequestListQuery = {
                    search: "",
                    unitId: null,
                    status: null,
                    contractorId: null,
                    priority: null,
                    sortBy: query.sortBy,
                    sortDir: query.sortDir,
                    page: 1,
                    pageSize: query.pageSize,
                  };
                  setQuery(resetQuery);
                  void runServerQuery(resetQuery);
                }}
                className="text-xs font-semibold text-indigo-600 hover:underline"
              >
                Clear filters
              </button>
            )}
          </div>

          <p className="text-xs text-slate-500">
            {loading
              ? "Loading..."
              : `Showing ${startRow}–${endRow} of ${data.totalCount} match${
                  data.totalCount === 1 ? "" : "es"
                }`}
          </p>
        </div>
      </div>

      {fetchError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {fetchError}
        </div>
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
              {data.requests.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-sm text-slate-500"
                  >
                    No maintenance requests match these filters.
                  </td>
                </tr>
              ) : (
                data.requests.map((req) => (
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

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
          <span>
            Page <span className="font-semibold">{data.page}</span> of{" "}
            <span className="font-semibold">{data.totalPages}</span> (
            {data.totalCount} total matches)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loading || data.page <= 1}
              onClick={() => updateQuery({ page: data.page - 1 })}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={loading || data.page >= data.totalPages}
              onClick={() => updateQuery({ page: data.page + 1 })}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
