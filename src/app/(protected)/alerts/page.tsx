import { redirect } from "next/navigation";
import { AlertsClient } from "@/components/AlertsClient";
import { getSession } from "@/lib/auth";
import { getOverdueRentAlerts } from "@/lib/rent";

export const dynamic = "force-dynamic";

export default async function AlertsPage() {
  const user = await getSession();
  if (!user) {
    redirect("/login");
  }

  if (user.role !== "manager") {
    return (
      <div className="rounded-xl border border-red-200 bg-white p-6 shadow-sm">
        <h1 className="text-lg font-bold text-red-700">403 — Access Denied</h1>
        <p className="mt-1 text-sm text-slate-600">
          Only property managers can view and dismiss rent alerts.
        </p>
      </div>
    );
  }

  const data = await getOverdueRentAlerts();

  return (
    <AlertsClient
      initialData={{
        ...data,
        dismissedAlerts: data.dismissedAlerts.map((item) => ({
          ...item,
          dismissedAt: item.dismissedAt.toISOString(),
        })),
      }}
    />
  );
}

