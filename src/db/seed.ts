import { config } from "dotenv";
import bcrypt from "bcryptjs";
import { and, eq } from "drizzle-orm";

// Load .env.local first (Next.js convention), then fallback to .env
config({ path: ".env.local" });
config({ path: ".env" });

import { db, getDb } from "./index";
import {
  maintenanceRequests,
  rentPayments,
  requestAssignments,
  requestEvents,
  units,
  users,
  type RequestPriority,
  type RequestStatus,
  type UserRole,
} from "./schema";

function daysAgo(days: number, hourOffset = 10): Date {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  d.setUTCHours(hourOffset, 0, 0, 0);
  return d;
}

function formatBillingMonth(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

function addMonths(date: Date, deltaMonths: number): Date {
  const copy = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + deltaMonths, 1));
  return copy;
}

interface SeedUser {
  email: string;
  password: string;
  name: string;
  role: UserRole;
}

interface SeedUnit {
  unitNumber: string;
  address: string;
  monthlyRentCents: number;
  tenantName: string;
  archivedAt: Date | null;
}

interface SeedRequest {
  unitNumber: string;
  description: string;
  priority: RequestPriority;
  status: RequestStatus;
  createdDaysAgo: number;
  resolvedDaysAgo?: number;
  createdByEmail: string;
  contractorEmails: string[];
  note?: string;
}

const DEMO_USERS: SeedUser[] = [
  {
    email: "manager@demo.com",
    password: "DemoManager123!",
    name: "Alex Morgan",
    role: "manager",
  },
  {
    email: "contractor1@demo.com",
    password: "DemoContractor123!",
    name: "Samira Chen",
    role: "contractor",
  },
  {
    email: "contractor2@demo.com",
    password: "DemoContractor123!",
    name: "Devon Brooks",
    role: "contractor",
  },
  {
    email: "contractor3@demo.com",
    password: "DemoContractor123!",
    name: "Luis Martinez",
    role: "contractor",
  },
];

const DEMO_UNITS: SeedUnit[] = [
  {
    unitNumber: "101",
    address: "142 Maple Ave, Apt 101",
    monthlyRentCents: 185000,
    tenantName: "Jordan Rivera",
    archivedAt: null,
  },
  {
    unitNumber: "102",
    address: "142 Maple Ave, Apt 102",
    monthlyRentCents: 195000,
    tenantName: "Priya Patel",
    archivedAt: null,
  },
  {
    unitNumber: "103",
    address: "142 Maple Ave, Apt 103",
    monthlyRentCents: 210000,
    tenantName: "Marcus Grant",
    archivedAt: null,
  },
  {
    unitNumber: "104",
    address: "142 Maple Ave, Apt 104",
    monthlyRentCents: 175000,
    tenantName: "Elena Rostova",
    archivedAt: null,
  },
  {
    unitNumber: "201",
    address: "88 Oak St, Unit 201",
    monthlyRentCents: 225000,
    tenantName: "Hannah Kim",
    archivedAt: null,
  },
  {
    unitNumber: "202",
    address: "88 Oak St, Unit 202",
    monthlyRentCents: 240000,
    tenantName: "Noah Bennett",
    archivedAt: null,
  },
  {
    unitNumber: "203",
    address: "88 Oak St, Unit 203",
    monthlyRentCents: 165000,
    tenantName: "Sofia Alvarez",
    archivedAt: null,
  },
  {
    unitNumber: "204",
    address: "88 Oak St, Unit 204",
    monthlyRentCents: 205000,
    tenantName: "Daniel Okafor",
    archivedAt: null,
  },
  {
    unitNumber: "301",
    address: "15 Cedar Ct, Unit 301",
    monthlyRentCents: 190000,
    tenantName: "Claire Beaumont",
    archivedAt: daysAgo(25),
  },
  {
    unitNumber: "302",
    address: "15 Cedar Ct, Unit 302",
    monthlyRentCents: 215000,
    tenantName: "Victor Morales",
    archivedAt: daysAgo(40),
  },
];

const DEMO_REQUESTS: SeedRequest[] = [
  // Reported (2)
  {
    unitNumber: "101",
    description: "Kitchen cabinet hinge loose under sink",
    priority: "medium",
    status: "reported",
    createdDaysAgo: 2,
    createdByEmail: "manager@demo.com",
    contractorEmails: [],
  },
  {
    unitNumber: "104",
    description: "Heating thermostat unresponsive in living room",
    priority: "urgent",
    status: "reported",
    createdDaysAgo: 1,
    createdByEmail: "contractor1@demo.com",
    contractorEmails: [],
  },

  // Triaged (3) — includes 1 unassigned request to demonstrate scheduled gate rule
  {
    unitNumber: "103",
    description: "Bathroom exhaust fan rattling loudly",
    priority: "high",
    status: "triaged",
    createdDaysAgo: 5,
    createdByEmail: "manager@demo.com",
    contractorEmails: [],
    note: "Tenant confirmed noise happens whenever light switch is on.",
  },
  {
    unitNumber: "201",
    description: "Front entryway ceiling fixture flickering",
    priority: "low",
    status: "triaged",
    createdDaysAgo: 6,
    createdByEmail: "manager@demo.com",
    contractorEmails: ["contractor1@demo.com"],
  },
  {
    unitNumber: "203",
    description: "Balcony sliding door latch sticks when locking",
    priority: "medium",
    status: "triaged",
    createdDaysAgo: 4,
    createdByEmail: "contractor2@demo.com",
    contractorEmails: ["contractor2@demo.com", "contractor3@demo.com"],
  },

  // Scheduled (3)
  {
    unitNumber: "102",
    description: "Slow drain in master shower and minor P-trap drip",
    priority: "high",
    status: "scheduled",
    createdDaysAgo: 3,
    createdByEmail: "manager@demo.com",
    contractorEmails: ["contractor1@demo.com", "contractor2@demo.com"],
    note: "Scheduled window tomorrow 9:00-11:00 AM with tenant access.",
  },
  {
    unitNumber: "202",
    description: "Water heater pilot light keeps shutting off",
    priority: "urgent",
    status: "scheduled",
    createdDaysAgo: 2,
    createdByEmail: "manager@demo.com",
    contractorEmails: ["contractor2@demo.com"],
  },
  {
    unitNumber: "204",
    description: "Bedroom window weatherstripping needs replacement",
    priority: "medium",
    status: "scheduled",
    createdDaysAgo: 4,
    createdByEmail: "contractor3@demo.com",
    contractorEmails: ["contractor3@demo.com"],
  },

  // Resolved across the last 8 weeks (10 requests, Weeks 0..7)
  {
    unitNumber: "101",
    description: "Replaced faulty GFCI outlet in kitchen",
    priority: "high",
    status: "resolved",
    createdDaysAgo: 3,
    resolvedDaysAgo: 1,
    createdByEmail: "manager@demo.com",
    contractorEmails: ["contractor1@demo.com"],
    note: "Tested trip/reset cycle; outlet passes load check.",
  },
  {
    unitNumber: "202",
    description: "Repaired hallway smoke detector hardwire connection",
    priority: "medium",
    status: "resolved",
    createdDaysAgo: 4,
    resolvedDaysAgo: 2,
    createdByEmail: "manager@demo.com",
    contractorEmails: ["contractor2@demo.com"],
  },
  {
    unitNumber: "102",
    description: "Reseated loose toilet tank gasket in guest bath",
    priority: "low",
    status: "resolved",
    createdDaysAgo: 11,
    resolvedDaysAgo: 8,
    createdByEmail: "contractor3@demo.com",
    contractorEmails: ["contractor3@demo.com"],
  },
  {
    unitNumber: "104",
    description: "Cleared backed-up main kitchen drain line",
    priority: "urgent",
    status: "resolved",
    createdDaysAgo: 13,
    resolvedDaysAgo: 10,
    createdByEmail: "manager@demo.com",
    contractorEmails: ["contractor1@demo.com", "contractor2@demo.com"],
    note: "Snaked 25ft from cleanout; advised tenant against grease disposal.",
  },
  {
    unitNumber: "201",
    description: "Fixed bedroom closet bi-fold door track",
    priority: "medium",
    status: "resolved",
    createdDaysAgo: 19,
    resolvedDaysAgo: 16,
    createdByEmail: "manager@demo.com",
    contractorEmails: ["contractor1@demo.com"],
  },
  {
    unitNumber: "203",
    description: "Patched drywall water spot near AC supply vent",
    priority: "high",
    status: "resolved",
    createdDaysAgo: 25,
    resolvedDaysAgo: 22,
    createdByEmail: "manager@demo.com",
    contractorEmails: ["contractor2@demo.com"],
  },
  {
    unitNumber: "103",
    description: "Replaced worn kitchen faucet aerator and cartridge",
    priority: "low",
    status: "resolved",
    createdDaysAgo: 32,
    resolvedDaysAgo: 29,
    createdByEmail: "manager@demo.com",
    contractorEmails: ["contractor3@demo.com"],
  },
  {
    unitNumber: "204",
    description: "Adjusted front deadbolt strike plate alignment",
    priority: "medium",
    status: "resolved",
    createdDaysAgo: 39,
    resolvedDaysAgo: 36,
    createdByEmail: "manager@demo.com",
    contractorEmails: ["contractor1@demo.com"],
  },
  {
    unitNumber: "301",
    description: "Deep-cleaned HVAC condenser coil before move-out",
    priority: "high",
    status: "resolved",
    createdDaysAgo: 46,
    resolvedDaysAgo: 43,
    createdByEmail: "manager@demo.com",
    contractorEmails: ["contractor2@demo.com"],
  },
  {
    unitNumber: "302",
    description: "Repainted scuffed hallway baseboards during turnover",
    priority: "medium",
    status: "resolved",
    createdDaysAgo: 54,
    resolvedDaysAgo: 51,
    createdByEmail: "manager@demo.com",
    contractorEmails: ["contractor3@demo.com"],
  },
];

async function seed() {
  const now = new Date();
  const currentMonth = formatBillingMonth(now);
  const previousMonth = formatBillingMonth(addMonths(now, -1));

  // 1. Users (upsert idempotently by email)
  const userMap = new Map<string, { id: number; name: string }>();

  for (const u of DEMO_USERS) {
    const passwordHash = await bcrypt.hash(u.password, 10);
    await db
      .insert(users)
      .values({
        email: u.email,
        passwordHash,
        name: u.name,
        role: u.role,
      })
      .onConflictDoNothing({ target: users.email });

    const [row] = await db
      .select({ id: users.id, name: users.name })
      .from(users)
      .where(eq(users.email, u.email));

    if (!row) {
      throw new Error(`Failed to resolve seeded user: ${u.email}`);
    }
    userMap.set(u.email, row);
  }

  const manager = userMap.get("manager@demo.com")!;

  // 2. Units (upsert idempotently by unit_number)
  const unitMap = new Map<string, { id: number; monthlyRentCents: number }>();

  for (const unit of DEMO_UNITS) {
    await db
      .insert(units)
      .values({
        unitNumber: unit.unitNumber,
        address: unit.address,
        monthlyRentCents: unit.monthlyRentCents,
        tenantName: unit.tenantName,
        archivedAt: unit.archivedAt,
      })
      .onConflictDoNothing({ target: units.unitNumber });

    const [row] = await db
      .select({
        id: units.id,
        monthlyRentCents: units.monthlyRentCents,
      })
      .from(units)
      .where(eq(units.unitNumber, unit.unitNumber));

    if (!row) {
      throw new Error(`Failed to resolve seeded unit: ${unit.unitNumber}`);
    }
    unitMap.set(unit.unitNumber, row);
  }

  // 3. Rent payments for previous month and current month (idempotent per unit + billing_month)
  const paymentPlan: Array<{
    unitNumber: string;
    billingMonth: string;
    amountCents: number;
    paidAt: Date;
  }> = [
    // Previous month: almost all paid in full; 104 unpaid, 203 underpaid; archived 301 & 302 paid
    { unitNumber: "101", billingMonth: previousMonth, amountCents: 185000, paidAt: daysAgo(30) },
    { unitNumber: "102", billingMonth: previousMonth, amountCents: 195000, paidAt: daysAgo(29) },
    { unitNumber: "103", billingMonth: previousMonth, amountCents: 210000, paidAt: daysAgo(28) },
    { unitNumber: "201", billingMonth: previousMonth, amountCents: 225000, paidAt: daysAgo(29) },
    { unitNumber: "202", billingMonth: previousMonth, amountCents: 240000, paidAt: daysAgo(30) },
    { unitNumber: "203", billingMonth: previousMonth, amountCents: 120000, paidAt: daysAgo(27) },
    { unitNumber: "204", billingMonth: previousMonth, amountCents: 205000, paidAt: daysAgo(28) },
    { unitNumber: "301", billingMonth: previousMonth, amountCents: 190000, paidAt: daysAgo(30) },
    { unitNumber: "302", billingMonth: previousMonth, amountCents: 215000, paidAt: daysAgo(31) },

    // Current month: 4 paid in full (101, 102, 202, 204), 2 underpaid (103, 203), 2 unpaid (104, 201)
    { unitNumber: "101", billingMonth: currentMonth, amountCents: 185000, paidAt: daysAgo(1, 9) },
    { unitNumber: "102", billingMonth: currentMonth, amountCents: 195000, paidAt: daysAgo(1, 11) },
    { unitNumber: "103", billingMonth: currentMonth, amountCents: 120000, paidAt: daysAgo(1, 14) },
    { unitNumber: "202", billingMonth: currentMonth, amountCents: 240000, paidAt: daysAgo(0, 9) },
    { unitNumber: "203", billingMonth: currentMonth, amountCents: 100000, paidAt: daysAgo(0, 10) },
    { unitNumber: "204", billingMonth: currentMonth, amountCents: 205000, paidAt: daysAgo(0, 11) },
  ];

  for (const payment of paymentPlan) {
    const unit = unitMap.get(payment.unitNumber)!;
    const existing = await db
      .select({ id: rentPayments.id })
      .from(rentPayments)
      .where(
        and(
          eq(rentPayments.unitId, unit.id),
          eq(rentPayments.billingMonth, payment.billingMonth)
        )
      )
      .limit(1);

    if (existing.length === 0) {
      await db.insert(rentPayments).values({
        unitId: unit.id,
        amountCents: payment.amountCents,
        billingMonth: payment.billingMonth,
        paidAt: payment.paidAt,
        recordedBy: manager.id,
      });
    }
  }

  // 4. Maintenance requests + assignments + immutable timeline events (idempotent per unit + description)
  for (const req of DEMO_REQUESTS) {
    const unit = unitMap.get(req.unitNumber)!;
    const creator = userMap.get(req.createdByEmail)!;

    const existingReq = await db
      .select({ id: maintenanceRequests.id })
      .from(maintenanceRequests)
      .where(
        and(
          eq(maintenanceRequests.unitId, unit.id),
          eq(maintenanceRequests.description, req.description)
        )
      )
      .limit(1);

    if (existingReq.length > 0) {
      continue;
    }

    const createdAt = daysAgo(req.createdDaysAgo, 9);
    const resolvedAt =
      req.resolvedDaysAgo !== undefined ? daysAgo(req.resolvedDaysAgo, 16) : null;
    const updatedAt = resolvedAt ?? daysAgo(Math.max(0, req.createdDaysAgo - 1), 14);

    await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(maintenanceRequests)
        .values({
          unitId: unit.id,
          description: req.description,
          priority: req.priority,
          status: req.status,
          createdBy: creator.id,
          createdAt,
          updatedAt,
        })
        .returning({ id: maintenanceRequests.id });

      // Initial creation event
      await tx.insert(requestEvents).values({
        requestId: inserted.id,
        actorId: creator.id,
        eventType: "created",
        oldValue: null,
        newValue: "reported",
        note: null,
        createdAt,
      });

      // Triaged transition
      if (req.status !== "reported") {
        await tx.insert(requestEvents).values({
          requestId: inserted.id,
          actorId: manager.id,
          eventType: "status_changed",
          oldValue: "reported",
          newValue: "triaged",
          note: null,
          createdAt: new Date(createdAt.getTime() + 2 * 60 * 60 * 1000),
        });
      }

      // Contractor assignment(s)
      for (let i = 0; i < req.contractorEmails.length; i++) {
        const contractor = userMap.get(req.contractorEmails[i])!;
        const assignedAt = new Date(createdAt.getTime() + (3 + i) * 60 * 60 * 1000);

        await tx
          .insert(requestAssignments)
          .values({
            requestId: inserted.id,
            contractorId: contractor.id,
            assignedAt,
          })
          .onConflictDoNothing();

        await tx.insert(requestEvents).values({
          requestId: inserted.id,
          actorId: manager.id,
          eventType: "contractor_assigned",
          oldValue: null,
          newValue: contractor.name,
          note: null,
          createdAt: assignedAt,
        });
      }

      // Scheduled transition
      if (req.status === "scheduled" || req.status === "resolved") {
        const scheduledAt = new Date(createdAt.getTime() + 6 * 60 * 60 * 1000);
        await tx.insert(requestEvents).values({
          requestId: inserted.id,
          actorId: manager.id,
          eventType: "status_changed",
          oldValue: "triaged",
          newValue: "scheduled",
          note: null,
          createdAt: scheduledAt,
        });
      }

      // Optional progress note
      if (req.note) {
        const noteAt = resolvedAt
          ? new Date(resolvedAt.getTime() - 60 * 60 * 1000)
          : new Date(createdAt.getTime() + 7 * 60 * 60 * 1000);
        const noteActor =
          req.contractorEmails.length > 0
            ? userMap.get(req.contractorEmails[0])!.id
            : manager.id;

        await tx.insert(requestEvents).values({
          requestId: inserted.id,
          actorId: noteActor,
          eventType: "note_added",
          oldValue: null,
          newValue: null,
          note: req.note,
          createdAt: noteAt,
        });
      }

      // Resolved transition (anchored to resolvedAt for 8-week chart)
      if (req.status === "resolved" && resolvedAt) {
        const resolverId =
          req.contractorEmails.length > 0
            ? userMap.get(req.contractorEmails[0])!.id
            : manager.id;

        await tx.insert(requestEvents).values({
          requestId: inserted.id,
          actorId: resolverId,
          eventType: "status_changed",
          oldValue: "scheduled",
          newValue: "resolved",
          note: null,
          createdAt: resolvedAt,
        });
      }
    });
  }

  console.log("Demo seed completed successfully.");
}

seed()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await getDb().$client.end();
  });

