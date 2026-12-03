import { and, asc, desc, eq, ilike, inArray, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import {
  maintenanceRequests,
  requestAssignments,
  requestEvents,
  units,
  users,
  type RequestEventType,
  type RequestPriority,
  type RequestStatus,
} from "@/db/schema";
import type { SessionUser } from "@/lib/auth";
import { isValidRequestPriority, isValidRequestStatus } from "@/lib/lifecycle";
import { parsePositiveIntId } from "@/lib/rent";

export type DbExecutor = Pick<typeof db, "select" | "insert">;

export async function appendRequestEvent(
  executor: DbExecutor,
  params: {
    requestId: number;
    actorId: number;
    eventType: RequestEventType;
    oldValue?: string | null;
    newValue?: string | null;
    note?: string | null;
    createdAt?: Date;
  }
) {
  const [event] = await executor
    .insert(requestEvents)
    .values({
      requestId: params.requestId,
      actorId: params.actorId,
      eventType: params.eventType,
      oldValue: params.oldValue ?? null,
      newValue: params.newValue ?? null,
      note: params.note ?? null,
      ...(params.createdAt ? { createdAt: params.createdAt } : {}),
    })
    .returning();

  return event;
}

export async function isContractorAssigned(
  requestId: number,
  contractorId: number
): Promise<boolean> {
  const [assignment] = await db
    .select({ contractorId: requestAssignments.contractorId })
    .from(requestAssignments)
    .where(
      and(
        eq(requestAssignments.requestId, requestId),
        eq(requestAssignments.contractorId, contractorId)
      )
    )
    .limit(1);

  return Boolean(assignment);
}

export async function getAuthorizedRequestDetail(
  requestId: number,
  user: SessionUser
) {
  const [reqRow] = await db
    .select({
      id: maintenanceRequests.id,
      unitId: maintenanceRequests.unitId,
      unitNumber: units.unitNumber,
      unitAddress: units.address,
      unitArchivedAt: units.archivedAt,
      description: maintenanceRequests.description,
      priority: maintenanceRequests.priority,
      status: maintenanceRequests.status,
      createdBy: maintenanceRequests.createdBy,
      createdByName: users.name,
      createdAt: maintenanceRequests.createdAt,
      updatedAt: maintenanceRequests.updatedAt,
    })
    .from(maintenanceRequests)
    .innerJoin(units, eq(maintenanceRequests.unitId, units.id))
    .innerJoin(users, eq(maintenanceRequests.createdBy, users.id))
    .where(eq(maintenanceRequests.id, requestId))
    .limit(1);

  if (!reqRow) {
    return { status: "not_found" as const };
  }

  const assignedContractors = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      assignedAt: requestAssignments.assignedAt,
    })
    .from(requestAssignments)
    .innerJoin(users, eq(requestAssignments.contractorId, users.id))
    .where(eq(requestAssignments.requestId, requestId))
    .orderBy(asc(users.name));

  if (
    user.role === "contractor" &&
    !assignedContractors.some((c) => c.id === user.id)
  ) {
    return { status: "forbidden" as const };
  }

  const events = await db
    .select({
      id: requestEvents.id,
      requestId: requestEvents.requestId,
      actorId: requestEvents.actorId,
      actorName: users.name,
      actorRole: users.role,
      eventType: requestEvents.eventType,
      oldValue: requestEvents.oldValue,
      newValue: requestEvents.newValue,
      note: requestEvents.note,
      createdAt: requestEvents.createdAt,
    })
    .from(requestEvents)
    .innerJoin(users, eq(requestEvents.actorId, users.id))
    .where(eq(requestEvents.requestId, requestId))
    .orderBy(asc(requestEvents.createdAt), asc(requestEvents.id));

  return {
    status: "ok" as const,
    request: reqRow,
    assignedContractors,
    events,
  };
}

export async function listContractors() {
  return db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
    })
    .from(users)
    .where(eq(users.role, "contractor"))
    .orderBy(asc(users.name));
}

export type RequestSortField = "created_at" | "priority" | "status";
export type SortDirection = "asc" | "desc";

export interface RequestListQuery {
  search: string;
  unitId: number | null;
  status: RequestStatus | null;
  contractorId: number | null;
  priority: RequestPriority | null;
  sortBy: RequestSortField;
  sortDir: SortDirection;
  page: number;
  pageSize: number;
}

function getParamValue(
  input:
    | URLSearchParams
    | Record<string, string | string[] | undefined>,
  key: string
): string | undefined {
  if (input instanceof URLSearchParams) {
    return input.get(key) ?? undefined;
  }
  const raw = input[key];
  return Array.isArray(raw) ? raw[0] : raw;
}

export function parseRequestListQuery(
  input:
    | URLSearchParams
    | Record<string, string | string[] | undefined>
): { ok: true; query: RequestListQuery } | { ok: false; error: string } {
  const search = (getParamValue(input, "search") ?? "").trim();

  const unitIdRaw = getParamValue(input, "unitId");
  let unitId: number | null = null;
  if (unitIdRaw !== undefined && unitIdRaw !== "") {
    unitId = parsePositiveIntId(unitIdRaw.trim());
    if (!unitId) {
      return { ok: false, error: "Invalid unitId filter." };
    }
  }

  const statusRaw = getParamValue(input, "status");
  let status: RequestStatus | null = null;
  if (statusRaw !== undefined && statusRaw !== "") {
    if (!isValidRequestStatus(statusRaw)) {
      return { ok: false, error: "Invalid status filter." };
    }
    status = statusRaw;
  }

  const contractorIdRaw = getParamValue(input, "contractorId");
  let contractorId: number | null = null;
  if (contractorIdRaw !== undefined && contractorIdRaw !== "") {
    contractorId = parsePositiveIntId(contractorIdRaw.trim());
    if (!contractorId) {
      return { ok: false, error: "Invalid contractorId filter." };
    }
  }

  const priorityRaw = getParamValue(input, "priority");
  let priority: RequestPriority | null = null;
  if (priorityRaw !== undefined && priorityRaw !== "") {
    if (!isValidRequestPriority(priorityRaw)) {
      return { ok: false, error: "Invalid priority filter." };
    }
    priority = priorityRaw;
  }

  const sortByRaw = getParamValue(input, "sortBy") ?? "created_at";
  const normalizedSortBy =
    sortByRaw === "createdAt" ? "created_at" : sortByRaw;
  if (
    normalizedSortBy !== "created_at" &&
    normalizedSortBy !== "priority" &&
    normalizedSortBy !== "status"
  ) {
    return {
      ok: false,
      error: "sortBy must be one of: created_at, priority, status.",
    };
  }

  const sortDirRaw = getParamValue(input, "sortDir") ?? "desc";
  if (sortDirRaw !== "asc" && sortDirRaw !== "desc") {
    return { ok: false, error: "sortDir must be asc or desc." };
  }

  const pageRaw = getParamValue(input, "page");
  let page = 1;
  if (pageRaw !== undefined && pageRaw !== "") {
    const parsedPage = parsePositiveIntId(pageRaw.trim());
    if (!parsedPage) {
      return { ok: false, error: "page must be a positive integer." };
    }
    page = parsedPage;
  }

  const pageSizeRaw = getParamValue(input, "pageSize");
  let pageSize = 10;
  if (pageSizeRaw !== undefined && pageSizeRaw !== "") {
    const parsedSize = parsePositiveIntId(pageSizeRaw.trim());
    if (!parsedSize || parsedSize > 50) {
      return {
        ok: false,
        error: "pageSize must be an integer between 1 and 50.",
      };
    }
    pageSize = parsedSize;
  }

  return {
    ok: true,
    query: {
      search,
      unitId,
      status,
      contractorId,
      priority,
      sortBy: normalizedSortBy,
      sortDir: sortDirRaw,
      page,
      pageSize,
    },
  };
}

export async function listRequestsForViewer(
  user: SessionUser,
  query: RequestListQuery
) {
  const conditions: SQL[] = [];

  // Role scope is strictly enforced on the server; contractors can never query other contractors' work.
  if (user.role === "contractor") {
    conditions.push(
      inArray(
        maintenanceRequests.id,
        db
          .select({ requestId: requestAssignments.requestId })
          .from(requestAssignments)
          .where(eq(requestAssignments.contractorId, user.id))
      )
    );
  } else if (query.contractorId !== null) {
    conditions.push(
      inArray(
        maintenanceRequests.id,
        db
          .select({ requestId: requestAssignments.requestId })
          .from(requestAssignments)
          .where(eq(requestAssignments.contractorId, query.contractorId))
      )
    );
  }

  if (query.search.length > 0) {
    const escaped = query.search.replace(/[%_\\]/g, "\\$&");
    conditions.push(ilike(maintenanceRequests.description, `%${escaped}%`));
  }

  if (query.unitId !== null) {
    conditions.push(eq(maintenanceRequests.unitId, query.unitId));
  }

  if (query.status !== null) {
    conditions.push(eq(maintenanceRequests.status, query.status));
  }

  if (query.priority !== null) {
    conditions.push(eq(maintenanceRequests.priority, query.priority));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const sortColumn =
    query.sortBy === "priority"
      ? maintenanceRequests.priority
      : query.sortBy === "status"
        ? maintenanceRequests.status
        : maintenanceRequests.createdAt;

  const primaryOrder =
    query.sortDir === "asc" ? asc(sortColumn) : desc(sortColumn);
  const tieBreaker =
    query.sortDir === "asc"
      ? asc(maintenanceRequests.id)
      : desc(maintenanceRequests.id);

  const offset = (query.page - 1) * query.pageSize;

  const [countResult, rows] = await Promise.all([
    db
      .select({ totalCount: sql<number>`count(*)::int` })
      .from(maintenanceRequests)
      .where(whereClause),
    db
      .select({
        id: maintenanceRequests.id,
        unitId: maintenanceRequests.unitId,
        unitNumber: units.unitNumber,
        unitAddress: units.address,
        description: maintenanceRequests.description,
        priority: maintenanceRequests.priority,
        status: maintenanceRequests.status,
        createdAt: maintenanceRequests.createdAt,
        updatedAt: maintenanceRequests.updatedAt,
      })
      .from(maintenanceRequests)
      .innerJoin(units, eq(maintenanceRequests.unitId, units.id))
      .where(whereClause)
      .orderBy(primaryOrder, tieBreaker)
      .limit(query.pageSize)
      .offset(offset),
  ]);

  const totalCount = countResult[0]?.totalCount ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / query.pageSize));

  if (rows.length === 0) {
    return {
      requests: [],
      totalCount,
      page: query.page,
      pageSize: query.pageSize,
      totalPages,
    };
  }

  const requestIds = rows.map((r) => r.id);
  const assignments = await db
    .select({
      requestId: requestAssignments.requestId,
      id: users.id,
      name: users.name,
      email: users.email,
    })
    .from(requestAssignments)
    .innerJoin(users, eq(requestAssignments.contractorId, users.id))
    .where(inArray(requestAssignments.requestId, requestIds))
    .orderBy(asc(users.name));

  const byRequest = new Map<
    number,
    Array<{ id: number; name: string; email: string }>
  >();
  for (const a of assignments) {
    const list = byRequest.get(a.requestId) ?? [];
    list.push({ id: a.id, name: a.name, email: a.email });
    byRequest.set(a.requestId, list);
  }

  return {
    requests: rows.map((r) => ({
      ...r,
      assignedContractors: byRequest.get(r.id) ?? [],
    })),
    totalCount,
    page: query.page,
    pageSize: query.pageSize,
    totalPages,
  };
}
