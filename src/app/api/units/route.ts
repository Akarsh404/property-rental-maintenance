import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { units } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import {
  isPgUniqueViolation,
  isValidBillingMonth,
  listUnitsWithRentStatus,
  parsePositiveCents,
} from "@/lib/rent";

export async function GET(request: NextRequest) {
  const auth = await requireRole("manager");
  if ("error" in auth) return auth.error;

  const viewParam = request.nextUrl.searchParams.get("view") ?? "active";
  if (viewParam !== "active" && viewParam !== "archived" && viewParam !== "all") {
    return NextResponse.json(
      { error: "Invalid view filter. Expected active, archived, or all." },
      { status: 400 }
    );
  }

  const billingMonthParam = request.nextUrl.searchParams.get("billingMonth");
  if (billingMonthParam && !isValidBillingMonth(billingMonthParam)) {
    return NextResponse.json(
      { error: "Invalid billingMonth. Expected YYYY-MM format." },
      { status: 400 }
    );
  }

  const data = await listUnitsWithRentStatus({
    view: viewParam,
    billingMonth: billingMonthParam ?? undefined,
  });

  return NextResponse.json(data, { status: 200 });
}

export async function POST(request: Request) {
  const auth = await requireRole("manager");
  if ("error" in auth) return auth.error;

  const body = await request.json().catch(() => null);
  const unitNumber =
    typeof body?.unitNumber === "string" ? body.unitNumber.trim() : "";
  const address =
    typeof body?.address === "string" ? body.address.trim() : "";
  const tenantName =
    typeof body?.tenantName === "string" ? body.tenantName.trim() : "";
  const monthlyRentCents = parsePositiveCents(
    body?.monthlyRentCents,
    body?.monthlyRentDollars
  );

  if (!unitNumber || !address || !tenantName) {
    return NextResponse.json(
      { error: "unitNumber, address, and tenantName are required." },
      { status: 400 }
    );
  }

  if (monthlyRentCents === null) {
    return NextResponse.json(
      { error: "Monthly rent must be a positive amount." },
      { status: 400 }
    );
  }

  try {
    const [created] = await db
      .insert(units)
      .values({
        unitNumber,
        address,
        tenantName,
        monthlyRentCents,
      })
      .returning();

    return NextResponse.json({ unit: created }, { status: 201 });
  } catch (error) {
    if (isPgUniqueViolation(error)) {
      return NextResponse.json(
        { error: `Unit number "${unitNumber}" already exists.` },
        { status: 409 }
      );
    }
    console.error("Create unit error:", error);
    return NextResponse.json(
      { error: "Failed to create unit." },
      { status: 500 }
    );
  }
}

