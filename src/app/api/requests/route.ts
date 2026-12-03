import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { maintenanceRequests, units } from "@/db/schema";
import {
  appendRequestEvent,
  listRequestsForViewer,
  parseRequestListQuery,
} from "@/lib/audit";
import { requireAuth } from "@/lib/auth";
import { isValidRequestPriority } from "@/lib/lifecycle";
import { parsePositiveIntId } from "@/lib/rent";

export async function GET(request: NextRequest) {
  const auth = await requireAuth();
  if ("error" in auth) return auth.error;

  const parsed = parseRequestListQuery(request.nextUrl.searchParams);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const data = await listRequestsForViewer(auth.user, parsed.query);
  return NextResponse.json(data, { status: 200 });
}

export async function POST(request: Request) {
  const auth = await requireAuth();
  if ("error" in auth) return auth.error;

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
          "Contractor assignments cannot be set on request creation. Only a property manager can assign contractors after creation.",
      },
      { status: 400 }
    );
  }

  const unitIdRaw = body.unitId;
  const unitId =
    typeof unitIdRaw === "number" && Number.isInteger(unitIdRaw) && unitIdRaw > 0
      ? unitIdRaw
      : typeof unitIdRaw === "string"
        ? parsePositiveIntId(unitIdRaw.trim())
        : null;

  if (!unitId) {
    return NextResponse.json(
      { error: "A valid unitId is required." },
      { status: 400 }
    );
  }

  const description =
    typeof body.description === "string" ? body.description.trim() : "";
  if (!description) {
    return NextResponse.json(
      { error: "description is required." },
      { status: 400 }
    );
  }

  const priorityInput = body.priority ?? "medium";
  if (!isValidRequestPriority(priorityInput)) {
    return NextResponse.json(
      { error: "priority must be one of: low, medium, high, urgent." },
      { status: 400 }
    );
  }

  const [unit] = await db
    .select({ id: units.id })
    .from(units)
    .where(eq(units.id, unitId))
    .limit(1);

  if (!unit) {
    return NextResponse.json({ error: "Unit not found." }, { status: 404 });
  }

  const created = await db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(maintenanceRequests)
      .values({
        unitId,
        description,
        priority: priorityInput,
        status: "reported",
        createdBy: auth.user.id,
      })
      .returning();

    await appendRequestEvent(tx, {
      requestId: inserted.id,
      actorId: auth.user.id,
      eventType: "created",
      oldValue: null,
      newValue: "reported",
      note: null,
    });

    return inserted;
  });

  return NextResponse.json({ request: created }, { status: 201 });
}

