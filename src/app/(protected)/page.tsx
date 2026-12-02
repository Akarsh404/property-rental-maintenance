import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export default async function ProtectedHomePage() {
  const user = await getSession();
  if (!user) {
    redirect("/login");
  }

  const isManager = user.role === "manager";

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Authenticated Workspace
        </p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">
          Welcome back, {user.name}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Signed in as <span className="font-mono text-slate-800">{user.email}</span>{" "}
          with role <span className="font-semibold">{user.role}</span>.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
          Server-Side Role Permissions
        </h2>
        {isManager ? (
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-slate-700">
            <li>Full portfolio access across all active and archived units</li>
            <li>Record single and bulk rent payments and export rent roll CSV</li>
            <li>Create, triage, schedule, resolve, and assign contractors to requests</li>
            <li>View portfolio dashboard metrics and manage overdue rent alerts</li>
          </ul>
        ) : (
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-slate-700">
            <li>View and update only maintenance requests assigned to you</li>
            <li>Create new maintenance requests and leave timeline notes</li>
            <li>
              Blocked on the server from viewing units, rent payments, alerts, or
              modifying contractor assignments
            </li>
          </ul>
        )}
      </div>
    </div>
  );
}

