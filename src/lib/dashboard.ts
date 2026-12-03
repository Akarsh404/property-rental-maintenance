import { and, asc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  maintenanceRequests,
  rentPayments,
  requestAssignments,
  requestEvents,
  users,
  type RequestStatus,
} from "@/db/schema";
import { REQUEST_STATUSES } from "@/lib/lifecycle";
import {
  getCurrentBillingMonth,
  listUnitsWithRentStatus,
  RENT_GRACE_PERIOD_DAYS,
} from "@/lib/rent";

export interface DashboardStatusBreakdown {
  status: RequestStatus;
  count: number;
}

export interface DashboardContractorBreakdown {
  contractorId: number;
  name: string;
  email: string;
  totalAssigned: number;
  openAssigned: number;
  resolvedAssigned: number;
}

export interface WeeklyResolvedPoint {
  weekStart: string;
  label: string;
  resolved: number;
}

export interface DashboardMetrics {
  billingMonth: string;
  gracePeriodDays: number;
  headlines: {
    openRequests: number;
    overdueUnits: number;
    resolvedThisWeek: number;
    totalRentCollectedCents: number;
  };
  byStatus: DashboardStatusBreakdown[];
  byContractor: DashboardContractorBreakdown[];
  unassignedRequests: number;
  weeklyResolved: WeeklyResolvedPoint[];
}

export function getUtcWeekStart(date: Date): Date {
  const copy = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );
  const day = copy.getUTCDay(); // 0=Sun, 1=Mon, ...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  copy.setUTCDate(copy.getUTCDate() + diffToMonday);
  copy.setUTCHours(0, 0, 0, 0);
  return copy;
}

function formatWeekKey(weekStart: Date): string {
  return weekStart.toISOString().slice(0, 10);
}

function formatWeekLabel(weekStart: Date): string {
  return weekStart.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export async function getDashboardMetrics(
  referenceDate = new Date()
): Promise<DashboardMetrics> {
  const billingMonth = getCurrentBillingMonth(referenceDate);
  const currentWeekStart = getUtcWeekStart(referenceDate);
  const eightWeeksStart = new Date(currentWeekStart);
  eightWeeksStart.setUTCDate(eightWeeksStart.getUTCDate() - 7 * 7);

  const [
    unitsData,
    monthRentRows,
    statusRows,
    contractorRows,
    unassignedRows,
    resolvedEvents,
  ] = await Promise.all([
    listUnitsWithRentStatus({
      view: "active",
      billingMonth,
      referenceDate,
    }),
    db
      .select({
        totalCollectedCents: sql<number>`coalesce(sum(${rentPayments.amountCents}), 0)::int`,
      })
      .from(rentPayments)
      .where(eq(rentPayments.billingMonth, billingMonth)),
    db
      .select({
        status: maintenanceRequests.status,
        count: sql<number>`count(*)::int`,
      })
      .from(maintenanceRequests)
      .groupBy(maintenanceRequests.status),
    db
      .select({
        contractorId: users.id,
        name: users.name,
        email: users.email,
        totalAssigned: sql<number>`count(${requestAssignments.requestId})::int`,
        openAssigned: sql<number>`coalesce(sum(case when ${maintenanceRequests.status} is not null and ${maintenanceRequests.status} <> 'resolved' then 1 else 0 end), 0)::int`,
        resolvedAssigned: sql<number>`coalesce(sum(case when ${maintenanceRequests.status} = 'resolved' then 1 else 0 end), 0)::int`,
      })
      .from(users)
      .leftJoin(requestAssignments, eq(users.id, requestAssignments.contractorId))
      .leftJoin(
        maintenanceRequests,
        eq(requestAssignments.requestId, maintenanceRequests.id)
      )
      .where(eq(users.role, "contractor"))
      .groupBy(users.id, users.name, users.email)
      .orderBy(asc(users.name)),
    db
      .select({
        count: sql<number>`count(*)::int`,
      })
      .from(maintenanceRequests)
      .where(
        sql`NOT EXISTS (SELECT 1 FROM ${requestAssignments} WHERE ${requestAssignments.requestId} = ${maintenanceRequests.id})`
      ),
    db
      .select({
        requestId: maintenanceRequests.id,
        resolvedAt: sql<Date>`max(${requestEvents.createdAt})`,
      })
      .from(maintenanceRequests)
      .innerJoin(
        requestEvents,
        and(
          eq(requestEvents.requestId, maintenanceRequests.id),
          eq(requestEvents.eventType, "status_changed"),
          eq(requestEvents.newValue, "resolved")
        )
      )
      .where(eq(maintenanceRequests.status, "resolved"))
      .groupBy(maintenanceRequests.id)
      .having(gte(sql`max(${requestEvents.createdAt})`, eightWeeksStart)),
  ]);

  const statusCountMap = new Map<RequestStatus, number>(
    statusRows.map((row) => [row.status, row.count])
  );

  const byStatus: DashboardStatusBreakdown[] = REQUEST_STATUSES.map(
    (status) => ({
      status,
      count: statusCountMap.get(status) ?? 0,
    })
  );

  const openRequests = byStatus
    .filter((item) => item.status !== "resolved")
    .reduce((sum, item) => sum + item.count, 0);

  const overdueUnits = unitsData.units.filter(
    (u) => u.rentSummary.isOverdue
  ).length;

  const totalRentCollectedCents = monthRentRows[0]?.totalCollectedCents ?? 0;

  const weekCounts = new Map<string, number>();
  const weeklyResolved: WeeklyResolvedPoint[] = [];

  for (let offset = 7; offset >= 0; offset--) {
    const start = new Date(currentWeekStart);
    start.setUTCDate(start.getUTCDate() - offset * 7);
    const key = formatWeekKey(start);
    weekCounts.set(key, 0);
    weeklyResolved.push({
      weekStart: key,
      label: formatWeekLabel(start),
      resolved: 0,
    });
  }

  for (const row of resolvedEvents) {
    const resolvedDate =
      row.resolvedAt instanceof Date
        ? row.resolvedAt
        : new Date(row.resolvedAt);
    const weekKey = formatWeekKey(getUtcWeekStart(resolvedDate));
    if (weekCounts.has(weekKey)) {
      weekCounts.set(weekKey, (weekCounts.get(weekKey) ?? 0) + 1);
    }
  }

  for (const point of weeklyResolved) {
    point.resolved = weekCounts.get(point.weekStart) ?? 0;
  }

  const currentWeekKey = formatWeekKey(currentWeekStart);
  const resolvedThisWeek = weekCounts.get(currentWeekKey) ?? 0;

  return {
    billingMonth,
    gracePeriodDays: RENT_GRACE_PERIOD_DAYS,
    headlines: {
      openRequests,
      overdueUnits,
      resolvedThisWeek,
      totalRentCollectedCents,
    },
    byStatus,
    byContractor: contractorRows,
    unassignedRequests: unassignedRows[0]?.count ?? 0,
    weeklyResolved,
  };
}

