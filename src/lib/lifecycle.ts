import type { RequestPriority, RequestStatus } from "@/db/schema";

export const REQUEST_STATUSES: readonly RequestStatus[] = [
  "reported",
  "triaged",
  "scheduled",
  "resolved",
];

export const REQUEST_PRIORITIES: readonly RequestPriority[] = [
  "low",
  "medium",
  "high",
  "urgent",
];

export const ALLOWED_TRANSITIONS: Record<
  RequestStatus,
  readonly RequestStatus[]
> = {
  reported: ["triaged"],
  triaged: ["scheduled"],
  scheduled: ["resolved"],
  resolved: ["triaged"],
};

export function isValidRequestStatus(value: unknown): value is RequestStatus {
  return (
    typeof value === "string" &&
    (REQUEST_STATUSES as readonly string[]).includes(value)
  );
}

export function isValidRequestPriority(
  value: unknown
): value is RequestPriority {
  return (
    typeof value === "string" &&
    (REQUEST_PRIORITIES as readonly string[]).includes(value)
  );
}

export type TransitionValidationResult =
  | { ok: true }
  | { ok: false; error: string };

export function validateStatusTransition(input: {
  currentStatus: RequestStatus;
  nextStatus: unknown;
  assignedContractorCount: number;
}): TransitionValidationResult {
  const { currentStatus, nextStatus, assignedContractorCount } = input;

  if (!isValidRequestStatus(nextStatus)) {
    return {
      ok: false,
      error: `Invalid status "${String(nextStatus)}". Valid statuses are: ${REQUEST_STATUSES.join(", ")}.`,
    };
  }

  if (currentStatus === nextStatus) {
    return {
      ok: false,
      error: `Request is already in "${currentStatus}" status.`,
    };
  }

  if (currentStatus === "resolved" && nextStatus === "reported") {
    return {
      ok: false,
      error:
        'Reopening a resolved request must return it to "triaged", not "reported".',
    };
  }

  const allowedNext = ALLOWED_TRANSITIONS[currentStatus];
  if (!allowedNext.includes(nextStatus)) {
    return {
      ok: false,
      error: `Cannot transition from "${currentStatus}" to "${nextStatus}". Allowed next status from "${currentStatus}": ${allowedNext.join(", ")}.`,
    };
  }

  if (nextStatus === "scheduled" && assignedContractorCount < 1) {
    return {
      ok: false,
      error:
        'Cannot move request to "scheduled" because no contractor is assigned. Assign at least one contractor first.',
    };
  }

  return { ok: true };
}

