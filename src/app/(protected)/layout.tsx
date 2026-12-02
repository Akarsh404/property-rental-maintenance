import Link from "next/link";
import { redirect } from "next/navigation";
import { LogoutButton } from "@/components/LogoutButton";
import { getSession } from "@/lib/auth";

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
              <Link href="/" className="hover:text-slate-900">
                Overview
              </Link>
              {isManager ? (
                <>
                  <span className="text-slate-400" title="Coming in upcoming steps">
                    Units
                  </span>
                  <span className="text-slate-400" title="Coming in upcoming steps">
                    Requests
                  </span>
                  <span className="text-slate-400" title="Coming in upcoming steps">
                    Dashboard
                  </span>
                  <span className="text-slate-400" title="Coming in upcoming steps">
                    Alerts
                  </span>
                </>
              ) : (
                <span className="text-slate-400" title="Coming in upcoming steps">
                  My Requests
                </span>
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

