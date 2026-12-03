import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { isValidBillingMonth, listUnitsWithRentStatus } from "@/lib/rent";

function escapeCsvCell(value: string): string {
  // Neutralize spreadsheet formula triggers and escape double quotes cleanly
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function formatCentsPlain(cents: number): string {
  return (cents / 100).toFixed(2);
}

export async function GET(request: NextRequest) {
  const auth = await requireRole("manager");
  if ("error" in auth) return auth.error;

  const billingMonthParam = request.nextUrl.searchParams.get("billingMonth");
  if (billingMonthParam && !isValidBillingMonth(billingMonthParam)) {
    return NextResponse.json(
      { error: "Invalid billingMonth. Expected YYYY-MM format." },
      { status: 400 }
    );
  }

  const data = await listUnitsWithRentStatus({
    view: "active",
    billingMonth: billingMonthParam ?? undefined,
  });

  const header = [
    "Unit Number",
    "Address",
    "Tenant Name",
    "Billing Month",
    "Monthly Rent ($)",
    "Paid Amount ($)",
    "Remaining Balance ($)",
    "Payment Status",
  ].join(",");

  const lines = data.units.map((u) =>
    [
      escapeCsvCell(u.unitNumber),
      escapeCsvCell(u.address),
      escapeCsvCell(u.tenantName),
      escapeCsvCell(data.billingMonth),
      formatCentsPlain(u.monthlyRentCents),
      formatCentsPlain(u.rentSummary.paidCents),
      formatCentsPlain(u.rentSummary.balanceCents),
      escapeCsvCell(u.rentSummary.label),
    ].join(",")
  );

  const csv = [header, ...lines].join("\r\n") + "\r\n";

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="rent-roll-${data.billingMonth}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

