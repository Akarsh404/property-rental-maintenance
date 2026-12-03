import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { maintenanceRequests, requestAssignments, users } from "@/db/schema";
import { appendRequestEvent } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { parsePositiveIntId } from "@/lib/rent";

function parseIdValue(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isInteger(raw) && raw > 0) return raw;
  if (typeof raw === "string") return parsePositiveIntId(raw.trim());
  return null;
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole("manager");
  if ("error" in auth) return auth.error;

  const { id } = await params;
  const requestId = parsePositiveIntId(id);
  if (!requestId) {
    return NextResponse.json({ error: "Invalid request id." }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  const contractorId = parseIdValue(body?.contractorId);
  if (!contractorId) {
    return NextResponse.json(
      { error: "A valid contractorId is required." },
      { status: 400 }
    );
  }

  const result = await db.transaction(async (tx) => {
    const [reqRow] = await tx
      .select({ id: maintenanceRequests.id })
      .from(maintenanceRequests)
      .where(eq(maintenanceRequests.id, requestId))
      .limit(1);

    if (!reqRow) {
      return { kind: "not_found" as const, error: "Maintenance request not found." };
    }

    const [contractor] = await tx
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        role: users.role,
      })
      .from(users)
      .where(eq(users.id, contractorId))
      .limit(1);

    if (!contractor) {
      return { kind: "not_found" as const, error: "Contractor not found." };
    }

    if (contractor.role !== "contractor") {
      return {
        kind: "bad_request" as const,
        error: "Only users with the contractor role can be assigned.",
      };
    }

    const inserted = await tx
      .insert(requestAssignments)
      .values({
        requestId,
        contractorId,
      })
      .onConflictDoNothing()
      .returning();

    if (inserted.length === 0) {
      return {
        kind: "conflict" as const,
        error: `${contractor.name} is already assigned to this request.`,
      };
    }

    const now = new Date();
    await tx
      .update(maintenanceRequests)
      .set({ updatedAt: now })
      .where(eq(maintenanceRequests.id, requestId));

    await appendRequestEvent(tx, {
      requestId,
      actorId: auth.user.id,
      eventType: "contractor_assigned",
      oldValue: null,
      newValue: contractor.name,
      note: null,
      createdAt: now,
    });

    return {
      kind: "ok" as const,
      contractor: {
        id: contractor.id,
        name: contractor.name,
        email: contractor.email,
      },
    };
  });

  if (result.kind === "not_found") {
    return NextResponse.json({ error: result.error }, { status: 404 });
  }
  if (result.kind === "bad_request") {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  if (result.kind === "conflict") {
    return NextResponse.json({ error: result.error }, { status: 409 });
  }

  return NextResponse.json(
    { assigned: true, contractor: result.contractor },
    { status: 201 }
  );
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole("manager");
  if ("error" in auth) return auth.error;

  const { id } = await params;
  const requestId = parsePositiveIntId(id);
  if (!requestId) {
    return NextResponse.json({ error: "Invalid request id." }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  const contractorId =
    parseIdValue(body?.contractorId) ??
    parseIdValue(request.nextUrl.searchParams.get("contractorId"));

  if (!contractorId) {
    return NextResponse.json(
      { error: "A valid contractorId is required." },
      { status: 400 }
    );
  }

  const result = await db.transaction(async (tx) => {
    const [reqRow] = await tx
      .select({ id: maintenanceRequests.id })
      .from(maintenanceRequests)
      .where(eq(maintenanceRequests.id, requestId))
      .limit(1);

    if (!reqRow) {
      return { kind: "not_found" as const, error: "Maintenance request not found." };
    }

    const [contractor] = await tx
      .select({ id: users.id, name: users.name })
      .from(users)
      .where(eq(users.id, contractorId))
      .limit(1);

    const deleted = await tx
      .delete(requestAssignments)
      .where(
        and(
          eq(requestAssignments.requestId, requestId),
          eq(requestAssignments.contractorId, contractorId)
        )
      )
      .returning();

    if (deleted.length === 0) {
      return {
        kind: "not_found" as const,
        error: "Contractor is not currently assigned to this request.",
      };
    }

    const now = new Date();
    await tx
      .update(maintenanceRequests)
      .set({ updatedAt: now })
      .where(eq(maintenanceRequests.id, requestId));

    await appendRequestEvent(tx, {
      requestId,
      actorId: auth.user.id,
      eventType: "contractor_unassigned",
      oldValue: contractor?.name ?? `Contractor #${contractorId}`,
      newValue: null,
      note: null,
      createdAt: now,
    });

    return { kind: "ok" as const };
  });

  if (result.kind === "not_found") {
    return NextResponse.json({ error: result.error }, { status: 404 });
  }

  return NextResponse.json({ unassigned: true, contractorId }, { status: 200 });
}

