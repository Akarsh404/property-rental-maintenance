import { NextResponse } from "next/server";
import { db } from "@/db";
import { rentPayments, units } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import {
  classifyRentAmount,
  isValidBillingMonth,
  parsePositiveCents,
  type RentClassification,
} from "@/lib/rent";

export type BulkRentRowStatus = Exclude<RentClassification, "unpaid"> | "unmatched";

interface BulkRowInput {
  unitNumber?: unknown;
  unitIdentifier?: unknown;
  amount?: unknown;
  amountDollars?: unknown;
  amountCents?: unknown;
}

export interface BulkRentReportRow {
  rowNumber: number;
  unitNumber: string;
  unitId: number | null;
  tenantName: string | null;
  expectedCents: number | null;
  receivedCents: number;
  status: BulkRentRowStatus;
}

export async function POST(request: Request) {
  const auth = await requireRole("manager");
  if ("error" in auth) return auth.error;

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const billingMonth =
    typeof body.billingMonth === "string" ? body.billingMonth.trim() : "";
  if (!isValidBillingMonth(billingMonth)) {
    return NextResponse.json(
      { error: "billingMonth must be in YYYY-MM format." },
      { status: 400 }
    );
  }

  if (!Array.isArray(body.rows) || body.rows.length === 0) {
    return NextResponse.json(
      { error: "Provide at least one rent payment row." },
      { status: 400 }
    );
  }

  const normalizedRows: Array<{
    rowNumber: number;
    unitNumber: string;
    amountCents: number;
  }> = [];

  for (let i = 0; i < body.rows.length; i++) {
    const raw = (body.rows[i] ?? {}) as BulkRowInput;
    const rawUnit =
      typeof raw.unitNumber === "string"
        ? raw.unitNumber
        : typeof raw.unitIdentifier === "string"
          ? raw.unitIdentifier
          : "";
    const unitNumber = rawUnit.trim();
    if (!unitNumber) {
      return NextResponse.json(
        { error: `Row ${i + 1}: unitNumber is required.` },
        { status: 400 }
      );
    }

    const amountCents = parsePositiveCents(
      raw.amountCents,
      raw.amountDollars ?? raw.amount
    );
    if (amountCents === null) {
      return NextResponse.json(
        {
          error: `Row ${i + 1} (${unitNumber}): amount must be a positive number.`,
        },
        { status: 400 }
      );
    }

    normalizedRows.push({
      rowNumber: i + 1,
      unitNumber,
      amountCents,
    });
  }

  const allUnits = await db
    .select({
      id: units.id,
      unitNumber: units.unitNumber,
      monthlyRentCents: units.monthlyRentCents,
      tenantName: units.tenantName,
    })
    .from(units);

  const unitByNumber = new Map(
    allUnits.map((u) => [u.unitNumber.trim().toLowerCase(), u])
  );

  const results: BulkRentReportRow[] = [];
  const paymentsToInsert: Array<{
    unitId: number;
    amountCents: number;
    billingMonth: string;
    recordedBy: number;
  }> = [];

  const summary = {
    totalRows: normalizedRows.length,
    matched: 0,
    underpaid: 0,
    overpaid: 0,
    unmatched: 0,
    recordedCount: 0,
  };

  for (const row of normalizedRows) {
    const unit = unitByNumber.get(row.unitNumber.toLowerCase());
    if (!unit) {
      summary.unmatched += 1;
      results.push({
        rowNumber: row.rowNumber,
        unitNumber: row.unitNumber,
        unitId: null,
        tenantName: null,
        expectedCents: null,
        receivedCents: row.amountCents,
        status: "unmatched",
      });
      continue;
    }

    const classification = classifyRentAmount(
      unit.monthlyRentCents,
      row.amountCents
    );
    const status = (
      classification === "unpaid" ? "underpaid" : classification
    ) as BulkRentRowStatus;

    summary[status] += 1;
    summary.recordedCount += 1;

    paymentsToInsert.push({
      unitId: unit.id,
      amountCents: row.amountCents,
      billingMonth,
      recordedBy: auth.user.id,
    });

    results.push({
      rowNumber: row.rowNumber,
      unitNumber: unit.unitNumber,
      unitId: unit.id,
      tenantName: unit.tenantName,
      expectedCents: unit.monthlyRentCents,
      receivedCents: row.amountCents,
      status,
    });
  }

  if (paymentsToInsert.length > 0) {
    await db.transaction(async (tx) => {
      await tx.insert(rentPayments).values(paymentsToInsert);
    });
  }

  return NextResponse.json(
    {
      billingMonth,
      summary,
      results,
    },
    { status: 201 }
  );
}

