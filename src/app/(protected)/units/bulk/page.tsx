import { asc, isNull } from "drizzle-orm";
import { redirect } from "next/navigation";
import { BulkRentClient } from "@/components/BulkRentClient";
import { db } from "@/db";
import { units } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { getCurrentBillingMonth } from "@/lib/rent";

export const dynamic = "force-dynamic";

export default async function BulkRentPage() {
  const user = await getSession();
  if (!user) {
    redirect("/login");
  }

  if (user.role !== "manager") {
    return (
      <div className="rounded-xl border border-red-200 bg-white p-6 shadow-sm">
        <h1 className="text-lg font-bold text-red-700">403 — Access Denied</h1>
        <p className="mt-1 text-sm text-slate-600">
          Only property managers can bulk-record rent payments.
        </p>
      </div>
    );
  }

  const activeUnits = await db
    .select({
      unitNumber: units.unitNumber,
      tenantName: units.tenantName,
      monthlyRentCents: units.monthlyRentCents,
    })
    .from(units)
    .where(isNull(units.archivedAt))
    .orderBy(asc(units.unitNumber));

  return (
    <BulkRentClient
      defaultMonth={getCurrentBillingMonth()}
      activeUnits={activeUnits}
    />
  );
}

