import { notFound, redirect } from "next/navigation";
import { RequestDetailClient } from "@/components/RequestDetailClient";
import { getAuthorizedRequestDetail, listContractors } from "@/lib/audit";
import { getSession } from "@/lib/auth";
import { parsePositiveIntId } from "@/lib/rent";

export const dynamic = "force-dynamic";

export default async function RequestDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getSession();
  if (!user) {
    redirect("/login");
  }

  const { id } = await params;
  const requestId = parsePositiveIntId(id);
  if (!requestId) {
    notFound();
  }

  const result = await getAuthorizedRequestDetail(requestId, user);
  if (result.status === "not_found") {
    notFound();
  }

  if (result.status === "forbidden") {
    return (
      <div className="rounded-xl border border-red-200 bg-white p-6 shadow-sm">
        <h1 className="text-lg font-bold text-red-700">403 — Access Denied</h1>
        <p className="mt-1 text-sm text-slate-600">
          You can only view maintenance requests assigned to you.
        </p>
      </div>
    );
  }

  const serialized = {
    request: {
      ...result.request,
      unitArchivedAt: result.request.unitArchivedAt
        ? result.request.unitArchivedAt.toISOString()
        : null,
      createdAt: result.request.createdAt.toISOString(),
      updatedAt: result.request.updatedAt.toISOString(),
    },
    assignedContractors: result.assignedContractors.map((c) => ({
      ...c,
      assignedAt: c.assignedAt.toISOString(),
    })),
    events: result.events.map((e) => ({
      ...e,
      createdAt: e.createdAt.toISOString(),
    })),
  };

  const availableContractors =
    user.role === "manager" ? await listContractors() : [];

  return (
    <RequestDetailClient
      initialData={serialized}
      viewerRole={user.role}
      availableContractors={availableContractors}
    />
  );
}

