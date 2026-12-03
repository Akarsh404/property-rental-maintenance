import Link from "next/link";
import { redirect } from "next/navigation";
import { LogoutButton } from "@/components/LogoutButton";
import { getSession } from "@/lib/auth";
import { getOverdueAlertCount } from "@/lib/rent";

export const dynamic = "force-dynamic";

export default async function ProtectedLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await getSession();
  if (!user) {
    redirect("/login");
  }

  const isManager = user.role === "manager";
  const alertCount = isManager ? await getOverdueAlertCount() : 0;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-6">
            <Link
              href="/"
              className="text-base font-bold tracking-tight text-slate-900"
            >
              HarborStone Ops
            </Link>

            <nav className="flex items-center gap-4 text-sm font-medium text-slate-600">
              {isManager ? (
                <>
                  <Link href="/dashboard" className="hover:text-slate-900">
                    Dashboard
                  </Link>
                  <Link href="/units" className="hover:text-slate-900">
                    Units
                  </Link>
                  <Link href="/requests" className="hover:text-slate-900">
                    Requests
                  </Link>
                  <Link
                    href="/alerts"
                    className="inline-flex items-center gap-1.5 hover:text-slate-900"
                  >
                    <span>Alerts</span>
                    <span
                      className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none ${
                        alertCount > 0
                          ? "bg-red-600 text-white"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {alertCount}
                    </span>
                  </Link>
                </>
              ) : (
                <Link href="/requests" className="hover:text-slate-900">
                  My Requests
                </Link>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="text-sm font-medium text-slate-900">{user.name}</p>
              <p className="text-xs text-slate-500">{user.email}</p>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                isManager
                  ? "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200"
                  : "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
              }`}
            >
              {user.role}
            </span>
            <LogoutButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}

