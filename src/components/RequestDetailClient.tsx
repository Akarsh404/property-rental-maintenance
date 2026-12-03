"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type {
  RequestEventType,
  RequestPriority,
  RequestStatus,
  UserRole,
} from "@/db/schema";

export interface SerializedRequestDetail {
  request: {
    id: number;
    unitId: number;
    unitNumber: string;
    unitAddress: string;
    unitArchivedAt: string | null;
    description: string;
    priority: RequestPriority;
    status: RequestStatus;
    createdBy: number;
    createdByName: string;
    createdAt: string;
    updatedAt: string;
  };
  assignedContractors: Array<{
    id: number;
    name: string;
    email: string;
    assignedAt: string;
  }>;
  events: Array<{
    id: number;
    requestId: number;
    actorId: number;
    actorName: string;
    actorRole: UserRole;
    eventType: RequestEventType;
    oldValue: string | null;
    newValue: string | null;
    note: string | null;
    createdAt: string;
  }>;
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

const NEXT_TRANSITION: Record<
  RequestStatus,
  { next: RequestStatus; label: string }
> = {
  reported: { next: "triaged", label: "Move to Triaged" },
  triaged: { next: "scheduled", label: "Move to Scheduled" },
  scheduled: { next: "resolved", label: "Mark Resolved" },
  resolved: { next: "triaged", label: "Reopen to Triaged" },
};

function describeEvent(event: SerializedRequestDetail["events"][number]): string {
  switch (event.eventType) {
    case "created":
      return `Created request (${event.newValue ?? "reported"})`;
    case "status_changed":
      return `Changed status from ${event.oldValue ?? "?"} to ${event.newValue ?? "?"}`;
    case "contractor_assigned":
      return `Assigned contractor ${event.newValue ?? ""}`.trim();
    case "contractor_unassigned":
      return `Unassigned contractor ${event.oldValue ?? ""}`.trim();
    case "note_added":
      return "Added a note";
  }
}

export function RequestDetailClient({
  initialData,
  viewerRole,
}: {
  initialData: SerializedRequestDetail;
  viewerRole: UserRole;
}) {
  const router = useRouter();
  const [data, setData] = useState<SerializedRequestDetail>(initialData);

  const [description, setDescription] = useState(
    initialData.request.description
  );
  const [priority, setPriority] = useState<RequestPriority>(
    initialData.request.priority
  );
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editSuccess, setEditSuccess] = useState<string | null>(null);

  const [transitionNote, setTransitionNote] = useState("");
  const [transitioning, setTransitioning] = useState(false);
  const [transitionError, setTransitionError] = useState<string | null>(null);

  const [noteText, setNoteText] = useState("");
  const [addingNote, setAddingNote] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);

  async function refreshRequest() {
    const res = await fetch(`/api/requests/${data.request.id}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const updated = (await res.json()) as SerializedRequestDetail;
      setData(updated);
      setDescription(updated.request.description);
      setPriority(updated.request.priority);
    }
    router.refresh();
  }

  async function handleEditSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSavingEdit(true);
    setEditError(null);
    setEditSuccess(null);

    try {
      const res = await fetch(`/api/requests/${data.request.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description, priority }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        setEditError(payload?.error ?? "Failed to update request.");
        return;
      }
      await refreshRequest();
      setEditSuccess("Description and priority saved.");
    } catch {
      setEditError("Network error while updating request.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleTransition(nextStatus: RequestStatus) {
    setTransitioning(true);
    setTransitionError(null);
    try {
      const res = await fetch(`/api/requests/${data.request.id}/transition`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          note: transitionNote,
        }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        setTransitionError(payload?.error ?? "Transition rejected.");
        return;
      }
      setTransitionNote("");
      await refreshRequest();
    } catch {
      setTransitionError("Network error while changing status.");
    } finally {
      setTransitioning(false);
    }
  }

  async function handleAddNote(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAddingNote(true);
    setNoteError(null);
    try {
      const res = await fetch(`/api/requests/${data.request.id}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: noteText }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        setNoteError(payload?.error ?? "Failed to add note.");
        return;
      }
      setNoteText("");
      await refreshRequest();
    } catch {
      setNoteError("Network error while posting note.");
    } finally {
      setAddingNote(false);
    }
  }

  const nextAction = NEXT_TRANSITION[data.request.status];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
            {viewerRole === "manager" ? (
              <Link
                href={`/units/${data.request.unitId}`}
                className="text-indigo-600 hover:underline"
              >
                &larr; Unit {data.request.unitNumber}
              </Link>
            ) : (
              <span>Unit {data.request.unitNumber}</span>
            )}
            <span>·</span>
            <span>{data.request.unitAddress}</span>
            {data.request.unitArchivedAt && (
              <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] text-slate-700">
                Archived Unit
              </span>
            )}
          </div>

          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            Maintenance Request #{data.request.id}
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Reported by {data.request.createdByName} on{" "}
            {new Date(data.request.createdAt).toLocaleString("en-US")}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${
              PRIORITY_BADGE[data.request.priority]
            }`}
          >
            {data.request.priority} priority
          </span>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ring-1 ${
              STATUS_BADGE[data.request.status]
            }`}
          >
            {data.request.status}
          </span>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <form
            onSubmit={handleEditSubmit}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <h2 className="text-base font-semibold text-slate-900">
              Request Details
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Managers and assigned contractors can update the description and
              priority.
            </p>

            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium uppercase text-slate-600">
                  Description
                </label>
                <textarea
                  required
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="max-w-xs">
                <label className="block text-xs font-medium uppercase text-slate-600">
                  Priority
                </label>
                <select
                  value={priority}
                  onChange={(e) =>
                    setPriority(e.target.value as RequestPriority)
                  }
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
            </div>

            {editError && (
              <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                {editError}
              </p>
            )}
            {editSuccess && (
              <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                {editSuccess}
              </p>
            )}

            <div className="mt-4 flex justify-end">
              <button
                type="submit"
                disabled={savingEdit}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {savingEdit ? "Saving..." : "Save Details"}
              </button>
            </div>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">
              Lifecycle Transition
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Flow: Reported &rarr; Triaged &rarr; Scheduled (requires an
              assigned contractor) &rarr; Resolved. Reopening returns to
              Triaged.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium uppercase text-slate-600">
                  Optional Transition Note
                </label>
                <input
                  value={transitionNote}
                  onChange={(e) => setTransitionNote(e.target.value)}
                  placeholder="Optional reason or scheduling detail..."
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              {transitionError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                >
                  {transitionError}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={transitioning}
                  onClick={() => handleTransition(nextAction.next)}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
                >
                  {transitioning ? "Updating..." : nextAction.label}
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Immutable Audit Timeline
                </h2>
                <p className="text-xs text-slate-500">
                  Append-only activity history — entries cannot be edited or
                  deleted.
                </p>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                {data.events.length} event(s)
              </span>
            </div>

            <form onSubmit={handleAddNote} className="mt-4 flex gap-2">
              <input
                required
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Add a permanent timeline note..."
                className="block flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={addingNote}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-60"
              >
                {addingNote ? "Posting..." : "Add Note"}
              </button>
            </form>

            {noteError && (
              <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                {noteError}
              </p>
            )}

            <ol className="mt-5 space-y-3 border-l-2 border-slate-200 pl-4">
              {data.events.map((event) => (
                <li key={event.id} className="relative">
                  <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-slate-400 ring-4 ring-white" />
                  <div className="rounded-lg border border-slate-100 bg-slate-50 px-3.5 py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-slate-900">
                        {describeEvent(event)}
                      </p>
                      <span className="text-xs text-slate-500">
                        {new Date(event.createdAt).toLocaleString("en-US")}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600">
                      by <span className="font-medium">{event.actorName}</span>{" "}
                      ({event.actorRole})
                    </p>
                    {event.note && (
                      <p className="mt-1.5 rounded bg-white px-2.5 py-1.5 text-sm text-slate-700 ring-1 ring-slate-200">
                        {event.note}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>

        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">
              Assigned Contractors ({data.assignedContractors.length})
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Only property managers can assign or unassign contractors.
            </p>

            {data.assignedContractors.length === 0 ? (
              <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                No contractors assigned yet. At least one contractor is required
                before scheduling.
              </p>
            ) : (
              <ul className="mt-4 space-y-2">
                {data.assignedContractors.map((contractor) => (
                  <li
                    key={contractor.id}
                    className="rounded-lg border border-slate-200 px-3 py-2"
                  >
                    <p className="text-sm font-medium text-slate-900">
                      {contractor.name}
                    </p>
                    <p className="text-xs text-slate-500">{contractor.email}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

