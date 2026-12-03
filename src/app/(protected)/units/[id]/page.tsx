import { notFound, redirect } from "next/navigation";
import { UnitDetailClient } from "@/components/UnitDetailClient";
import { getSession } from "@/lib/auth";
import { getUnitDetailWithHistory, parsePositiveIntId } from "@/lib/rent";

export const dynamic = "force-dynamic";

export default async function UnitDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getSession();
  if (!user) {
    redirect("/login");
  }

  if (user.role !== "manager") {
    return (
      <div className="rounded-xl border border-red-200 bg-white p-6 shadow-sm">
        <h1 className="text-lg font-bold text-red-700">403 — Access Denied</h1>
        <p className="mt-1 text-sm text-slate-600">
          Only property managers can view unit details or rent payments.
        </p>
      </div>
    );
  }

  const { id } = await params;
  const unitId = parsePositiveIntId(id);
  if (!unitId) {
    notFound();
  }

  const detail = await getUnitDetailWithHistory(unitId);
  if (!detail) {
    notFound();
  }

  const serialized = {
    unit: {
      ...detail.unit,
      archivedAt: detail.unit.archivedAt
        ? detail.unit.archivedAt.toISOString()
        : null,
      createdAt: detail.unit.createdAt.toISOString(),
    },
    currentMonth: detail.currentMonth,
    gracePeriodDays: detail.gracePeriodDays,
    rentSummary: detail.rentSummary,
    payments: detail.payments.map((p) => ({
      ...p,
      paidAt: p.paidAt.toISOString(),
    })),
    maintenanceRequests: detail.maintenanceRequests.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    })),
  };

  return <UnitDetailClient initialDetail={serialized} />;
}

