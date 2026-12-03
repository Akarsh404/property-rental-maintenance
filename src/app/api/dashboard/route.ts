import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { getDashboardMetrics } from "@/lib/dashboard";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireRole("manager");
  if ("error" in auth) return auth.error;

  const metrics = await getDashboardMetrics();
  return NextResponse.json(metrics, { status: 200 });
}

