import { and, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  maintenanceRequests,
  rentAlertDismissals,
  rentPayments,
  units,
  users,
  type Unit,
} from "@/db/schema";

/**
 * Rent is due on the 1st of every calendar month.
 * Days 1..RENT_GRACE_PERIOD_DAYS (inclusive) are within the grace period;
 * starting on day (RENT_GRACE_PERIOD_DAYS + 1), any unpaid or underpaid balance is overdue.
 */
export const RENT_GRACE_PERIOD_DAYS = 3;

export type RentClassification = "matched" | "underpaid" | "overpaid" | "unpaid";

export type RentDisplayStatus =
  | "paid"
  | "overpaid"
  | "overdue"
  | "underpaid_grace"
  | "due_grace";

export interface MonthlyRentSummary {
  billingMonth: string;
  expectedCents: number;
  paidCents: number;
  balanceCents: number;
  classification: RentClassification;
  isSatisfied: boolean;
  isPastGracePeriod: boolean;
  isOverdue: boolean;
  displayStatus: RentDisplayStatus;
  label: string;
}

export interface UnitWithRentSummary extends Unit {
  rentSummary: MonthlyRentSummary;
}

export function getCurrentBillingMonth(referenceDate = new Date()): string {
  const year = referenceDate.getUTCFullYear();
  const month = String(referenceDate.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function isValidBillingMonth(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function dollarsToCents(raw: unknown): number | null {
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || raw <= 0) return null;
    const cents = Math.round(raw * 100);
    return cents > 0 ? cents : null;
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim().replace(/[$,]/g, "");
    if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed <= 0) return null;
    const cents = Math.round(parsed * 100);
    return cents > 0 ? cents : null;
  }
  return null;
}

export function parsePositiveCents(
  centsInput: unknown,
  dollarsInput?: unknown
): number | null {
  if (centsInput !== undefined && centsInput !== null) {
    if (
      typeof centsInput === "number" &&
      Number.isInteger(centsInput) &&
      centsInput > 0
    ) {
      return centsInput;
    }
    return null;
  }
  if (dollarsInput !== undefined && dollarsInput !== null) {
    return dollarsToCents(dollarsInput);
  }
  return null;
}

export function formatCents(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}

export function isPastGracePeriod(
  billingMonth: string,
  referenceDate = new Date()
): boolean {
  const currentMonth = getCurrentBillingMonth(referenceDate);
  if (billingMonth < currentMonth) return true;
  if (billingMonth > currentMonth) return false;
  return referenceDate.getUTCDate() > RENT_GRACE_PERIOD_DAYS;
}

export function classifyRentAmount(
  expectedCents: number,
  paidCents: number
): RentClassification {
  if (paidCents <= 0) return "unpaid";
  if (paidCents < expectedCents) return "underpaid";
  if (paidCents === expectedCents) return "matched";
  return "overpaid";
}

export function computeMonthlyRentSummary(
  monthlyRentCents: number,
  paidCents: number,
  billingMonth: string,
  referenceDate = new Date()
): MonthlyRentSummary {
  const classification = classifyRentAmount(monthlyRentCents, paidCents);
  const pastGrace = isPastGracePeriod(billingMonth, referenceDate);
  const isSatisfied = paidCents >= monthlyRentCents;
  const isOverdue = !isSatisfied && pastGrace;
  const balanceCents = Math.max(0, monthlyRentCents - paidCents);

  let displayStatus: RentDisplayStatus;
  let label: string;

  if (classification === "matched") {
    displayStatus = "paid";
    label = "Paid";
  } else if (classification === "overpaid") {
    displayStatus = "overpaid";
    label = "Overpaid";
  } else if (isOverdue) {
    displayStatus = "overdue";
    label = classification === "underpaid" ? "Overdue (Underpaid)" : "Overdue";
  } else if (classification === "underpaid") {
    displayStatus = "underpaid_grace";
    label = "Underpaid (Grace period)";
  } else {
    displayStatus = "due_grace";
    label = "Due (Grace period)";
  }

  return {
    billingMonth,
    expectedCents: monthlyRentCents,
    paidCents,
    balanceCents,
    classification,
    isSatisfied,
    isPastGracePeriod: pastGrace,
    isOverdue,
    displayStatus,
    label,
  };
}

export async function listUnitsWithRentStatus(options?: {
  view?: "active" | "archived" | "all";
  billingMonth?: string;
  referenceDate?: Date;
}): Promise<{
  billingMonth: string;
  gracePeriodDays: number;
  units: UnitWithRentSummary[];
}> {
  const referenceDate = options?.referenceDate ?? new Date();
  const billingMonth =
    options?.billingMonth && isValidBillingMonth(options.billingMonth)
      ? options.billingMonth
      : getCurrentBillingMonth(referenceDate);
  const view = options?.view ?? "active";

  const whereClause =
    view === "active"
      ? isNull(units.archivedAt)
      : view === "archived"
        ? isNotNull(units.archivedAt)
        : undefined;

  const unitRows = await db
    .select()
    .from(units)
    .where(whereClause)
    .orderBy(units.unitNumber);

  const paymentSums = await db
    .select({
      unitId: rentPayments.unitId,
      totalPaidCents: sql<number>`coalesce(sum(${rentPayments.amountCents}), 0)::int`,
    })
    .from(rentPayments)
    .where(eq(rentPayments.billingMonth, billingMonth))
    .groupBy(rentPayments.unitId);

  const paidMap = new Map<number, number>(
    paymentSums.map((row) => [row.unitId, row.totalPaidCents])
  );

  const enriched: UnitWithRentSummary[] = unitRows.map((unit) => {
    const paidCents = paidMap.get(unit.id) ?? 0;
    return {
      ...unit,
      rentSummary: computeMonthlyRentSummary(
        unit.monthlyRentCents,
        paidCents,
        billingMonth,
        referenceDate
      ),
    };
  });

  return {
    billingMonth,
    gracePeriodDays: RENT_GRACE_PERIOD_DAYS,
    units: enriched,
  };
}

export async function getUnitPayments(unitId: number) {
  return db
    .select({
      id: rentPayments.id,
      unitId: rentPayments.unitId,
      amountCents: rentPayments.amountCents,
      billingMonth: rentPayments.billingMonth,
      paidAt: rentPayments.paidAt,
      recordedBy: rentPayments.recordedBy,
      recordedByName: users.name,
    })
    .from(rentPayments)
    .innerJoin(users, eq(rentPayments.recordedBy, users.id))
    .where(eq(rentPayments.unitId, unitId))
    .orderBy(desc(rentPayments.billingMonth), desc(rentPayments.paidAt));
}

export async function getUnitDetailWithHistory(
  unitId: number,
  referenceDate = new Date()
) {
  const [unit] = await db
    .select()
    .from(units)
    .where(eq(units.id, unitId))
    .limit(1);

  if (!unit) {
    return null;
  }

  const currentMonth = getCurrentBillingMonth(referenceDate);
  const payments = await getUnitPayments(unitId);

  const currentMonthPaidCents = payments
    .filter((p) => p.billingMonth === currentMonth)
    .reduce((sum, p) => sum + p.amountCents, 0);

  const rentSummary = computeMonthlyRentSummary(
    unit.monthlyRentCents,
    currentMonthPaidCents,
    currentMonth,
    referenceDate
  );

  const requests = await db
    .select({
      id: maintenanceRequests.id,
      unitId: maintenanceRequests.unitId,
      description: maintenanceRequests.description,
      priority: maintenanceRequests.priority,
      status: maintenanceRequests.status,
      createdAt: maintenanceRequests.createdAt,
      updatedAt: maintenanceRequests.updatedAt,
    })
    .from(maintenanceRequests)
    .where(eq(maintenanceRequests.unitId, unitId))
    .orderBy(desc(maintenanceRequests.createdAt));

  return {
    unit,
    currentMonth,
    gracePeriodDays: RENT_GRACE_PERIOD_DAYS,
    rentSummary,
    payments,
    maintenanceRequests: requests,
  };
}

export function isPgUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const record = error as { code?: unknown; cause?: unknown };
  if (record.code === "23505") return true;
  if (record.cause && typeof record.cause === "object") {
    return (record.cause as { code?: unknown }).code === "23505";
  }
  return false;
}

export function parsePositiveIntId(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export interface OverdueRentAlertItem {
  unitId: number;
  unitNumber: string;
  address: string;
  tenantName: string;
  monthlyRentCents: number;
  paidCents: number;
  balanceCents: number;
  label: string;
}

export interface DismissedRentAlertItem extends OverdueRentAlertItem {
  dismissedAt: Date;
  dismissedByName: string;
}

export async function getOverdueRentAlerts(referenceDate = new Date()) {
  const billingMonth = getCurrentBillingMonth(referenceDate);
  const pastGrace = isPastGracePeriod(billingMonth, referenceDate);

  const [unitsData, dismissalRows] = await Promise.all([
    listUnitsWithRentStatus({
      view: "active",
      billingMonth,
      referenceDate,
    }),
    db
      .select({
        unitId: rentAlertDismissals.unitId,
        dismissedAt: rentAlertDismissals.dismissedAt,
        dismissedByName: users.name,
      })
      .from(rentAlertDismissals)
      .innerJoin(users, eq(rentAlertDismissals.dismissedBy, users.id))
      .where(
        and(
          eq(rentAlertDismissals.billingMonth, billingMonth)
        )
      ),
  ]);

  const dismissedMap = new Map(
    dismissalRows.map((d) => [
      d.unitId,
      { dismissedAt: d.dismissedAt, dismissedByName: d.dismissedByName },
    ])
  );

  const overdueUnits = unitsData.units.filter((u) => u.rentSummary.isOverdue);

  const alerts: OverdueRentAlertItem[] = [];
  const dismissedAlerts: DismissedRentAlertItem[] = [];

  for (const unit of overdueUnits) {
    const base: OverdueRentAlertItem = {
      unitId: unit.id,
      unitNumber: unit.unitNumber,
      address: unit.address,
      tenantName: unit.tenantName,
      monthlyRentCents: unit.monthlyRentCents,
      paidCents: unit.rentSummary.paidCents,
      balanceCents: unit.rentSummary.balanceCents,
      label: unit.rentSummary.label,
    };
    const dismissal = dismissedMap.get(unit.id);
    if (dismissal) {
      dismissedAlerts.push({
        ...base,
        dismissedAt: dismissal.dismissedAt,
        dismissedByName: dismissal.dismissedByName,
      });
    } else {
      alerts.push(base);
    }
  }

  return {
    billingMonth,
    gracePeriodDays: RENT_GRACE_PERIOD_DAYS,
    isPastGracePeriod: pastGrace,
    count: alerts.length,
    alerts,
    dismissedAlerts,
  };
}

export async function getOverdueAlertCount(
  referenceDate = new Date()
): Promise<number> {
  const result = await getOverdueRentAlerts(referenceDate);
  return result.count;
}
