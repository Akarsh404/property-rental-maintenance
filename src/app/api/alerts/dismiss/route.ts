import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { rentAlertDismissals, units } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import {
  getCurrentBillingMonth,
  isValidBillingMonth,
  parsePositiveIntId,
} from "@/lib/rent";

export async function POST(request: Request) {
  const auth = await requireRole("manager");
  if ("error" in auth) return auth.error;

  const body = await request.json().catch(() => null);
  const unitIdRaw = body?.unitId;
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

  const billingMonth =
    typeof body?.billingMonth === "string" && body.billingMonth.trim()
      ? body.billingMonth.trim()
      : getCurrentBillingMonth();

  if (!isValidBillingMonth(billingMonth)) {
    return NextResponse.json(
      { error: "billingMonth must be in YYYY-MM format." },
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

  await db
    .insert(rentAlertDismissals)
    .values({
      unitId,
      billingMonth,
      dismissedBy: auth.user.id,
    })
    .onConflictDoNothing();

  return NextResponse.json(
    { dismissed: true, unitId, billingMonth },
    { status: 201 }
  );
}

