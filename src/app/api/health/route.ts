import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const result = await db.execute(sql`
      SELECT count(*)::int AS table_count
      FROM information_schema.tables
      WHERE table_schema = 'public'
    `);
    const row = result.rows[0] as { table_count?: number } | undefined;

    return NextResponse.json({
      ok: true,
      database: "connected",
      tableCount: row?.table_count ?? 0,
    });
  } catch (error) {
    console.error("Health check failed:", error);
    return NextResponse.json(
      { ok: false, database: "error" },
      { status: 500 }
    );
  }
}

