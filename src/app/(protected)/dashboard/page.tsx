import Link from "next/link";
import { redirect } from "next/navigation";
import { ResolvedChart } from "@/components/ResolvedChart";
import { getSession } from "@/lib/auth";
import { getDashboardMetrics } from "@/lib/dashboard";
import { formatCents } from "@/lib/rent";

export const dynamic = "force-dynamic";

const STATUS_LABELS: Record<string, string> = {
  reported: "Reported",
  triaged: "Triaged",
  scheduled: "Scheduled",
  resolved: "Resolved",
};

const STATUS_BAR_COLORS: Record<string, string> = {
  reported: "bg-slate-500",
  triaged: "bg-amber-500",
  scheduled: "bg-indigo-600",
  resolved: "bg-emerald-600",
};

export default async function DashboardPage() {
  const user = await getSession();
  if (!user) {
    redirect("/login");
  }

  if (user.role !== "manager") {
    return (
      <div className="rounded-xl border border-red-200 bg-white p-6 shadow-sm">
        <h1 className="text-lg font-bold text-red-700">403 — Access Denied</h1>
        <p className="mt-1 text-sm text-slate-600">
          Only property managers can view the portfolio dashboard.
        </p>
      </div>
    );
  }

  const metrics = await getDashboardMetrics();
  const totalRequests = metrics.byStatus.reduce((sum, s) => sum + s.count, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Portfolio Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Operations summary for{" "}
            <span className="font-mono font-medium text-slate-800">
              {metrics.billingMonth}
            </span>{" "}
            ({metrics.gracePeriodDays}-day rent grace period).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/units"
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            Manage Units
          </Link>
          <Link
            href="/requests"
            className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            All Requests
          </Link>
        </div>
      </div>

      {/* 4 Headline KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Open Maintenance Requests
          </p>
          <p className="mt-2 text-3xl font-bold text-slate-900">
            {metrics.headlines.openRequests}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Reported, triaged, or scheduled
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Units Overdue ({metrics.billingMonth})
          </p>
          <p
            className={`mt-2 text-3xl font-bold ${
              metrics.headlines.overdueUnits > 0
                ? "text-red-600"
                : "text-slate-900"
            }`}
          >
            {metrics.headlines.overdueUnits}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Unpaid or underpaid past day {metrics.gracePeriodDays}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Resolved This Week
          </p>
          <p className="mt-2 text-3xl font-bold text-emerald-700">
            {metrics.headlines.resolvedThisWeek}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Closed since Monday (UTC)
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Rent Collected ({metrics.billingMonth})
          </p>
          <p className="mt-2 font-mono text-3xl font-bold text-slate-900">
            {formatCents(metrics.headlines.totalRentCollectedCents)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Sum of payments recorded this month
          </p>
        </div>
      </div>

      {/* 8-week Chart */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Requests Resolved Per Week (Last 8 Weeks)
            </h2>
            <p className="text-xs text-slate-500">
              Weekly resolution trend grouped by Monday-start weeks
            </p>
          </div>
        </div>
        <ResolvedChart data={metrics.weeklyResolved} />
      </div>

      {/* Breakdowns by Status and by Contractor */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">
            Maintenance Requests by Status
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {totalRequests} total requests across all units
          </p>

          <div className="mt-4 space-y-3">
            {metrics.byStatus.map((item) => {
              const pct =
                totalRequests > 0
                  ? Math.round((item.count / totalRequests) * 100)
                  : 0;
              return (
                <div key={item.status} className="space-y-1">
                  <div className="flex items-center justify-between text-sm">
                    <Link
                      href={`/requests?status=${item.status}`}
                      className="font-medium text-slate-800 hover:text-indigo-600 hover:underline"
                    >
                      {STATUS_LABELS[item.status] ?? item.status}
                    </Link>
                    <span className="font-mono text-xs text-slate-600">
                      {item.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${
                        STATUS_BAR_COLORS[item.status] ?? "bg-slate-600"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Maintenance Requests by Contractor
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Note: requests with multiple contractors count toward each
                assignee.
              </p>
            </div>
            <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
              Unassigned: {metrics.unassignedRequests}
            </span>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Contractor</th>
                  <th className="px-3 py-2 text-right">Open</th>
                  <th className="px-3 py-2 text-right">Resolved</th>
                  <th className="px-3 py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {metrics.byContractor.map((c) => (
                  <tr key={c.contractorId}>
                    <td className="px-3 py-2.5">
                      <Link
                        href={`/requests?contractorId=${c.contractorId}`}
                        className="font-medium text-indigo-700 hover:underline"
                      >
                        {c.name}
                      </Link>
                      <p className="text-xs text-slate-500">{c.email}</p>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-800">
                      {c.openAssigned}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-emerald-700">
                      {c.resolvedAssigned}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-900">
                      {c.totalAssigned}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

