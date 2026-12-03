import { asc, isNull } from "drizzle-orm";
import { redirect } from "next/navigation";
import { RequestsListClient } from "@/components/RequestsListClient";
import { db } from "@/db";
import { units } from "@/db/schema";
import { listRequestsForViewer } from "@/lib/audit";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function RequestsPage() {
  const user = await getSession();
  if (!user) {
    redirect("/login");
  }

  const [requests, unitOptions] = await Promise.all([
    listRequestsForViewer(user),
    db
      .select({
        id: units.id,
        unitNumber: units.unitNumber,
        address: units.address,
      })
      .from(units)
      .where(isNull(units.archivedAt))
      .orderBy(asc(units.unitNumber)),
  ]);

  const serializedRequests = requests.map((r) => ({
    ...r,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }));

  return (
    <RequestsListClient
      initialRequests={serializedRequests}
      unitOptions={unitOptions}
      viewerRole={user.role}
    />
  );
}

