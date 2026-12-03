import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { maintenanceRequests } from "@/db/schema";
import { appendRequestEvent, isContractorAssigned } from "@/lib/audit";
import { requireAuth } from "@/lib/auth";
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
  const note = typeof body?.note === "string" ? body.note.trim() : "";
  if (!note) {
    return NextResponse.json(
      { error: "Note text cannot be empty." },
      { status: 400 }
    );
  }

  const [existing] = await db
    .select({ id: maintenanceRequests.id })
    .from(maintenanceRequests)
    .where(eq(maintenanceRequests.id, requestId))
    .limit(1);

  if (!existing) {
    return NextResponse.json(
      { error: "Maintenance request not found." },
      { status: 404 }
    );
  }

  if (auth.user.role === "contractor") {
    const assigned = await isContractorAssigned(requestId, auth.user.id);
    if (!assigned) {
      return NextResponse.json(
        { error: "Forbidden: you are not assigned to this maintenance request." },
        { status: 403 }
      );
    }
  }

  const event = await db.transaction(async (tx) => {
    const now = new Date();
    await tx
      .update(maintenanceRequests)
      .set({ updatedAt: now })
      .where(eq(maintenanceRequests.id, requestId));

    return appendRequestEvent(tx, {
      requestId,
      actorId: auth.user.id,
      eventType: "note_added",
      oldValue: null,
      newValue: null,
      note,
      createdAt: now,
    });
  });

  return NextResponse.json({ event }, { status: 201 });
}
