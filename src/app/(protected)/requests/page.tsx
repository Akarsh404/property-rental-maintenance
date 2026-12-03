import { asc } from "drizzle-orm";
import { redirect } from "next/navigation";
import { RequestsListClient } from "@/components/RequestsListClient";
import { db } from "@/db";
import { units } from "@/db/schema";
import {
  listContractors,
  listRequestsForViewer,
  parseRequestListQuery,
} from "@/lib/audit";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function RequestsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getSession();
  if (!user) {
    redirect("/login");
  }

  const resolvedParams = await searchParams;
  const parsed = parseRequestListQuery(resolvedParams);
  const initialQuery = parsed.ok
    ? parsed.query
    : {
        search: "",
        unitId: null,
        status: null,
        contractorId: null,
        priority: null,
        sortBy: "created_at" as const,
        sortDir: "desc" as const,
        page: 1,
        pageSize: 10,
      };

  const [listData, allUnits, contractors] = await Promise.all([
    listRequestsForViewer(user, initialQuery),
    db
      .select({
        id: units.id,
        unitNumber: units.unitNumber,
        address: units.address,
        archivedAt: units.archivedAt,
      })
      .from(units)
      .orderBy(asc(units.unitNumber)),
    user.role === "manager" ? listContractors() : Promise.resolve([]),
  ]);

  const serializedRequests = listData.requests.map((r) => ({
    ...r,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }));

  const unitOptions = allUnits.map((u) => ({
    id: u.id,
    unitNumber: u.unitNumber,
    address: u.address,
    archived: u.archivedAt !== null,
  }));

  return (
    <RequestsListClient
      initialData={{
        requests: serializedRequests,
        totalCount: listData.totalCount,
        page: listData.page,
        pageSize: listData.pageSize,
        totalPages: listData.totalPages,
      }}
      initialQuery={initialQuery}
      unitOptions={unitOptions}
      contractorOptions={contractors}
      viewerRole={user.role}
    />
  );
}
