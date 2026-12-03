import { NextResponse } from "next/server";
import { listContractors } from "@/lib/audit";
import { requireRole } from "@/lib/auth";

export async function GET() {
  const auth = await requireRole("manager");
  if ("error" in auth) return auth.error;

  const contractors = await listContractors();
  return NextResponse.json({ contractors }, { status: 200 });
}

