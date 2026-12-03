import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { getOverdueRentAlerts } from "@/lib/rent";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireRole("manager");
  if ("error" in auth) return auth.error;

  const data = await getOverdueRentAlerts();
  return NextResponse.json(data, { status: 200 });
}

