import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { units } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import {
  getUnitDetailWithHistory,
  isPgUniqueViolation,
  parsePositiveCents,
  parsePositiveIntId,
} from "@/lib/rent";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole("manager");
  if ("error" in auth) return auth.error;

  const { id } = await params;
  const unitId = parsePositiveIntId(id);
  if (!unitId) {
    return NextResponse.json({ error: "Invalid unit id." }, { status: 400 });
  }

  const detail = await getUnitDetailWithHistory(unitId);
  if (!detail) {
    return NextResponse.json({ error: "Unit not found." }, { status: 404 });
  }

  return NextResponse.json(detail, { status: 200 });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole("manager");
  if ("error" in auth) return auth.error;

  const { id } = await params;
  const unitId = parsePositiveIntId(id);
  if (!unitId) {
    return NextResponse.json({ error: "Invalid unit id." }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const updates: Partial<{
    unitNumber: string;
    address: string;
    tenantName: string;
    monthlyRentCents: number;
    archivedAt: Date | null;
  }> = {};

  if (body.unitNumber !== undefined) {
    const val = typeof body.unitNumber === "string" ? body.unitNumber.trim() : "";
    if (!val) {
      return NextResponse.json(
        { error: "unitNumber cannot be empty." },
        { status: 400 }
      );
    }
    updates.unitNumber = val;
  }

  if (body.address !== undefined) {
    const val = typeof body.address === "string" ? body.address.trim() : "";
    if (!val) {
      return NextResponse.json(
        { error: "address cannot be empty." },
        { status: 400 }
      );
    }
    updates.address = val;
  }

  if (body.tenantName !== undefined) {
    const val = typeof body.tenantName === "string" ? body.tenantName.trim() : "";
    if (!val) {
      return NextResponse.json(
        { error: "tenantName cannot be empty." },
        { status: 400 }
      );
    }
    updates.tenantName = val;
  }

  if (
    body.monthlyRentCents !== undefined ||
    body.monthlyRentDollars !== undefined
  ) {
    const cents = parsePositiveCents(
      body.monthlyRentCents,
      body.monthlyRentDollars
    );
    if (cents === null) {
      return NextResponse.json(
        { error: "Monthly rent must be a positive amount." },
        { status: 400 }
      );
    }
    updates.monthlyRentCents = cents;
  }

  if (body.archived !== undefined) {
    if (typeof body.archived !== "boolean") {
      return NextResponse.json(
        { error: "archived must be a boolean." },
        { status: 400 }
      );
    }
    updates.archivedAt = body.archived ? new Date() : null;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json(
      { error: "No valid fields provided to update." },
      { status: 400 }
    );
  }

  try {
    const [updated] = await db
      .update(units)
      .set(updates)
      .where(eq(units.id, unitId))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Unit not found." }, { status: 404 });
    }

    return NextResponse.json({ unit: updated }, { status: 200 });
  } catch (error) {
    if (isPgUniqueViolation(error)) {
      return NextResponse.json(
        { error: "A unit with that unit number already exists." },
        { status: 409 }
      );
    }
    console.error("Update unit error:", error);
    return NextResponse.json(
      { error: "Failed to update unit." },
      { status: 500 }
    );
  }
}

