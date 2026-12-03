import { redirect } from "next/navigation";
import { UnitsPortfolioClient } from "@/components/UnitsPortfolioClient";
import { getSession } from "@/lib/auth";
import { listUnitsWithRentStatus } from "@/lib/rent";

export const dynamic = "force-dynamic";

export default async function UnitsPage() {
  const user = await getSession();
  if (!user) {
    redirect("/login");
  }

  if (user.role !== "manager") {
    return (
      <div className="rounded-xl border border-red-200 bg-white p-6 shadow-sm">
        <h1 className="text-lg font-bold text-red-700">403 — Access Denied</h1>
        <p className="mt-1 text-sm text-slate-600">
          Only property managers can view portfolio units or rent records.
        </p>
      </div>
    );
  }

  const data = await listUnitsWithRentStatus({ view: "active" });

  const serializedUnits = data.units.map((u) => ({
    ...u,
    archivedAt: u.archivedAt ? u.archivedAt.toISOString() : null,
    createdAt: u.createdAt.toISOString(),
  }));

  return (
    <UnitsPortfolioClient
      initialBillingMonth={data.billingMonth}
      gracePeriodDays={data.gracePeriodDays}
      initialUnits={serializedUnits}
    />
  );
}

