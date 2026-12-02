import { relations, sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const userRoleEnum = pgEnum("user_role", ["manager", "contractor"]);

export const requestPriorityEnum = pgEnum("request_priority", [
  "low",
  "medium",
  "high",
  "urgent",
]);

export const requestStatusEnum = pgEnum("request_status", [
  "reported",
  "triaged",
  "scheduled",
  "resolved",
]);

export const requestEventTypeEnum = pgEnum("request_event_type", [
  "created",
  "status_changed",
  "contractor_assigned",
  "contractor_unassigned",
  "note_added",
]);

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name").notNull(),
  role: userRoleEnum("role").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const units = pgTable(
  "units",
  {
    id: serial("id").primaryKey(),
    unitNumber: text("unit_number").notNull().unique(),
    address: text("address").notNull(),
    monthlyRentCents: integer("monthly_rent_cents").notNull(),
    tenantName: text("tenant_name").notNull(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    check("units_monthly_rent_positive", sql`${table.monthlyRentCents} > 0`),
    index("units_archived_at_idx").on(table.archivedAt),
  ]
);

export const rentPayments = pgTable(
  "rent_payments",
  {
    id: serial("id").primaryKey(),
    unitId: integer("unit_id")
      .notNull()
      .references(() => units.id, { onDelete: "restrict" }),
    amountCents: integer("amount_cents").notNull(),
    billingMonth: text("billing_month").notNull(),
    paidAt: timestamp("paid_at", { withTimezone: true }).defaultNow().notNull(),
    recordedBy: integer("recorded_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
  },
  (table) => [
    check("rent_payments_amount_positive", sql`${table.amountCents} > 0`),
    check(
      "rent_payments_billing_month_format",
      sql`${table.billingMonth} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`
    ),
    index("rent_payments_unit_month_idx").on(table.unitId, table.billingMonth),
    index("rent_payments_billing_month_idx").on(table.billingMonth),
  ]
);

export const maintenanceRequests = pgTable(
  "maintenance_requests",
  {
    id: serial("id").primaryKey(),
    unitId: integer("unit_id")
      .notNull()
      .references(() => units.id, { onDelete: "restrict" }),
    description: text("description").notNull(),
    priority: requestPriorityEnum("priority").notNull().default("medium"),
    status: requestStatusEnum("status").notNull().default("reported"),
    createdBy: integer("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("maintenance_requests_unit_id_idx").on(table.unitId),
    index("maintenance_requests_status_idx").on(table.status),
    index("maintenance_requests_priority_idx").on(table.priority),
    index("maintenance_requests_created_at_idx").on(table.createdAt),
  ]
);

export const requestAssignments = pgTable(
  "request_assignments",
  {
    requestId: integer("request_id")
      .notNull()
      .references(() => maintenanceRequests.id, { onDelete: "cascade" }),
    contractorId: integer("contractor_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    assignedAt: timestamp("assigned_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.requestId, table.contractorId] }),
    index("request_assignments_contractor_id_idx").on(table.contractorId),
  ]
);

export const requestEvents = pgTable(
  "request_events",
  {
    id: serial("id").primaryKey(),
    requestId: integer("request_id")
      .notNull()
      .references(() => maintenanceRequests.id, { onDelete: "restrict" }),
    actorId: integer("actor_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    eventType: requestEventTypeEnum("event_type").notNull(),
    oldValue: text("old_value"),
    newValue: text("new_value"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("request_events_request_created_idx").on(
      table.requestId,
      table.createdAt
    ),
    index("request_events_type_created_idx").on(
      table.eventType,
      table.createdAt
    ),
  ]
);

export const rentAlertDismissals = pgTable(
  "rent_alert_dismissals",
  {
    id: serial("id").primaryKey(),
    unitId: integer("unit_id")
      .notNull()
      .references(() => units.id, { onDelete: "restrict" }),
    billingMonth: text("billing_month").notNull(),
    dismissedBy: integer("dismissed_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    dismissedAt: timestamp("dismissed_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    check(
      "rent_alert_dismissals_billing_month_format",
      sql`${table.billingMonth} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`
    ),
    uniqueIndex("rent_alert_dismissals_unit_month_uidx").on(
      table.unitId,
      table.billingMonth
    ),
  ]
);

// Drizzle relational helpers
export const usersRelations = relations(users, ({ many }) => ({
  recordedPayments: many(rentPayments),
  createdRequests: many(maintenanceRequests),
  assignments: many(requestAssignments),
  events: many(requestEvents),
  dismissedAlerts: many(rentAlertDismissals),
}));

export const unitsRelations = relations(units, ({ many }) => ({
  rentPayments: many(rentPayments),
  maintenanceRequests: many(maintenanceRequests),
  alertDismissals: many(rentAlertDismissals),
}));

export const rentPaymentsRelations = relations(rentPayments, ({ one }) => ({
  unit: one(units, {
    fields: [rentPayments.unitId],
    references: [units.id],
  }),
  recorder: one(users, {
    fields: [rentPayments.recordedBy],
    references: [users.id],
  }),
}));

export const maintenanceRequestsRelations = relations(
  maintenanceRequests,
  ({ one, many }) => ({
    unit: one(units, {
      fields: [maintenanceRequests.unitId],
      references: [units.id],
    }),
    creator: one(users, {
      fields: [maintenanceRequests.createdBy],
      references: [users.id],
    }),
    assignments: many(requestAssignments),
    events: many(requestEvents),
  })
);

export const requestAssignmentsRelations = relations(
  requestAssignments,
  ({ one }) => ({
    request: one(maintenanceRequests, {
      fields: [requestAssignments.requestId],
      references: [maintenanceRequests.id],
    }),
    contractor: one(users, {
      fields: [requestAssignments.contractorId],
      references: [users.id],
    }),
  })
);

export const requestEventsRelations = relations(requestEvents, ({ one }) => ({
  request: one(maintenanceRequests, {
    fields: [requestEvents.requestId],
    references: [maintenanceRequests.id],
  }),
  actor: one(users, {
    fields: [requestEvents.actorId],
    references: [users.id],
  }),
}));

export const rentAlertDismissalsRelations = relations(
  rentAlertDismissals,
  ({ one }) => ({
    unit: one(units, {
      fields: [rentAlertDismissals.unitId],
      references: [units.id],
    }),
    dismisser: one(users, {
      fields: [rentAlertDismissals.dismissedBy],
      references: [users.id],
    }),
  })
);

export type UserRole = (typeof userRoleEnum.enumValues)[number];
export type RequestPriority = (typeof requestPriorityEnum.enumValues)[number];
export type RequestStatus = (typeof requestStatusEnum.enumValues)[number];
export type RequestEventType = (typeof requestEventTypeEnum.enumValues)[number];

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Unit = typeof units.$inferSelect;
export type NewUnit = typeof units.$inferInsert;
export type RentPayment = typeof rentPayments.$inferSelect;
export type NewRentPayment = typeof rentPayments.$inferInsert;
export type MaintenanceRequest = typeof maintenanceRequests.$inferSelect;
export type NewMaintenanceRequest = typeof maintenanceRequests.$inferInsert;
export type RequestAssignment = typeof requestAssignments.$inferSelect;
export type RequestEvent = typeof requestEvents.$inferSelect;
export type RentAlertDismissal = typeof rentAlertDismissals.$inferSelect;

