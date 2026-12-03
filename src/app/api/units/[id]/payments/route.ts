import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { rentPayments, units } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import {
  getUnitPayments,
  isValidBillingMonth,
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

  const [unit] = await db
    .select({ id: units.id })
    .from(units)
    .where(eq(units.id, unitId))
    .limit(1);

  if (!unit) {
    return NextResponse.json({ error: "Unit not found." }, { status: 404 });
  }

  const payments = await getUnitPayments(unitId);

  return NextResponse.json({ payments }, { status: 200 });
}

export async function POST(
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

  const [unit] = await db
    .select({ id: units.id })
    .from(units)
    .where(eq(units.id, unitId))
    .limit(1);

  if (!unit) {
    return NextResponse.json({ error: "Unit not found." }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  const amountCents = parsePositiveCents(
    body?.amountCents,
    body?.amountDollars
  );
  const billingMonth =
    typeof body?.billingMonth === "string" ? body.billingMonth.trim() : "";

  if (amountCents === null) {
    return NextResponse.json(
      { error: "Payment amount must be a positive amount." },
      { status: 400 }
    );
  }

  if (!isValidBillingMonth(billingMonth)) {
    return NextResponse.json(
      { error: "billingMonth must be in YYYY-MM format." },
      { status: 400 }
    );
  }

  let paidAt = new Date();
  if (body?.paidAt !== undefined && body.paidAt !== null && body.paidAt !== "") {
    const parsedDate = new Date(String(body.paidAt));
    if (Number.isNaN(parsedDate.getTime())) {
      return NextResponse.json(
        { error: "Invalid paidAt timestamp." },
        { status: 400 }
      );
    }
    paidAt = parsedDate;
  }

  const [payment] = await db
    .insert(rentPayments)
    .values({
      unitId,
      amountCents,
      billingMonth,
      paidAt,
      recordedBy: auth.user.id,
    })
    .returning();

  return NextResponse.json({ payment }, { status: 201 });
}
