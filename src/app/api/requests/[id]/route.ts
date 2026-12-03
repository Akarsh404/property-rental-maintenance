import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { maintenanceRequests } from "@/db/schema";
import { getAuthorizedRequestDetail, isContractorAssigned } from "@/lib/audit";
import { requireAuth } from "@/lib/auth";
import { isValidRequestPriority } from "@/lib/lifecycle";
import { parsePositiveIntId } from "@/lib/rent";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if ("error" in auth) return auth.error;

  const { id } = await params;
  const requestId = parsePositiveIntId(id);
  if (!requestId) {
    return NextResponse.json({ error: "Invalid request id." }, { status: 400 });
  }

  const result = await getAuthorizedRequestDetail(requestId, auth.user);
  if (result.status === "not_found") {
    return NextResponse.json(
      { error: "Maintenance request not found." },
      { status: 404 }
    );
  }
  if (result.status === "forbidden") {
    return NextResponse.json(
      { error: "Forbidden: you are not assigned to this maintenance request." },
      { status: 403 }
    );
  }

  return NextResponse.json(
    {
      request: result.request,
      assignedContractors: result.assignedContractors,
      events: result.events,
    },
    { status: 200 }
  );
}

export async function PATCH(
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
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  if (
    body.contractorIds !== undefined ||
    body.assignedContractors !== undefined ||
    body.contractors !== undefined
  ) {
    return NextResponse.json(
      {
        error:
          "Assigned contractors cannot be edited on this endpoint. Only property managers can manage assignments.",
      },
      { status: 400 }
    );
  }

  if (body.status !== undefined) {
    return NextResponse.json(
      {
        error:
          "Status changes must use POST /api/requests/[id]/transition so lifecycle rules are enforced.",
      },
      { status: 400 }
    );
  }

  const updates: Partial<{
    description: string;
    priority: "low" | "medium" | "high" | "urgent";
    updatedAt: Date;
  }> = {};

  if (body.description !== undefined) {
    const desc =
      typeof body.description === "string" ? body.description.trim() : "";
    if (!desc) {
      return NextResponse.json(
        { error: "description cannot be empty." },
        { status: 400 }
      );
    }
    updates.description = desc;
  }

  if (body.priority !== undefined) {
    if (!isValidRequestPriority(body.priority)) {
      return NextResponse.json(
        { error: "priority must be one of: low, medium, high, urgent." },
        { status: 400 }
      );
    }
    updates.priority = body.priority;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json(
      { error: "Provide description or priority to update." },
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

  updates.updatedAt = new Date();

  const [updated] = await db
    .update(maintenanceRequests)
    .set(updates)
    .where(eq(maintenanceRequests.id, requestId))
    .returning();

  return NextResponse.json({ request: updated }, { status: 200 });
}
