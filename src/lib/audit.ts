import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  maintenanceRequests,
  requestAssignments,
  requestEvents,
  units,
  users,
  type RequestEventType,
} from "@/db/schema";
import type { SessionUser } from "@/lib/auth";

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

export async function listRequestsForViewer(user: SessionUser) {
  const assignedFilter =
    user.role === "contractor"
      ? inArray(
          maintenanceRequests.id,
          db
            .select({ requestId: requestAssignments.requestId })
            .from(requestAssignments)
            .where(eq(requestAssignments.contractorId, user.id))
        )
      : undefined;

  const rows = await db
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
    .where(assignedFilter)
    .orderBy(desc(maintenanceRequests.createdAt), desc(maintenanceRequests.id));

  if (rows.length === 0) {
    return [];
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

  return rows.map((r) => ({
    ...r,
    assignedContractors: byRequest.get(r.id) ?? [],
  }));
}
