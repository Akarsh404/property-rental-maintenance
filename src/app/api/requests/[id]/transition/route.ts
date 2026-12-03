import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { maintenanceRequests, requestAssignments } from "@/db/schema";
import { appendRequestEvent } from "@/lib/audit";
import { requireAuth } from "@/lib/auth";
import { validateStatusTransition } from "@/lib/lifecycle";
import { parsePositiveIntId } from "@/lib/rent";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if ("error" in auth) return auth.error;

  const { id } = await params;
  const requestId = parsePositiveIntId(id);
  if (!requestId) {
    return NextResponse.json({ error: "Invalid request id." }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  const nextStatus = body?.status;
  const note =
    typeof body?.note === "string" && body.note.trim().length > 0
      ? body.note.trim()
      : null;

  const txResult = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(maintenanceRequests)
      .where(eq(maintenanceRequests.id, requestId))
      .limit(1);

    if (!existing) {
      return { kind: "not_found" as const };
    }

    const assigned = await tx
      .select({ contractorId: requestAssignments.contractorId })
      .from(requestAssignments)
      .where(eq(requestAssignments.requestId, requestId));

    if (
      auth.user.role === "contractor" &&
      !assigned.some((a) => a.contractorId === auth.user.id)
    ) {
      return { kind: "forbidden" as const };
    }

    const check = validateStatusTransition({
      currentStatus: existing.status,
      nextStatus,
      assignedContractorCount: assigned.length,
    });

    if (!check.ok) {
      return { kind: "invalid" as const, error: check.error };
    }

    const validNext = nextStatus as typeof existing.status;
    const now = new Date();

    const [updated] = await tx
      .update(maintenanceRequests)
      .set({
        status: validNext,
        updatedAt: now,
      })
      .where(eq(maintenanceRequests.id, requestId))
      .returning();

    await appendRequestEvent(tx, {
      requestId,
      actorId: auth.user.id,
      eventType: "status_changed",
      oldValue: existing.status,
      newValue: validNext,
      note,
      createdAt: now,
    });

    return { kind: "ok" as const, request: updated };
  });

  if (txResult.kind === "not_found") {
    return NextResponse.json(
      { error: "Maintenance request not found." },
      { status: 404 }
    );
  }
  if (txResult.kind === "forbidden") {
    return NextResponse.json(
      { error: "Forbidden: you are not assigned to this maintenance request." },
      { status: 403 }
    );
  }
  if (txResult.kind === "invalid") {
    return NextResponse.json({ error: txResult.error }, { status: 400 });
  }

  return NextResponse.json({ request: txResult.request }, { status: 200 });
}

