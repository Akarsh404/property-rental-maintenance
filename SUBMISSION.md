# Submission

Fill this in and commit it. This is the first file we open.

## Links

- **GitHub repository:** https://github.com/Akarsh404/property-rental-maintenance
- **Live application:** https://property-rental-maintenance.vercel.app

## Notes for the reviewer

- **Cold starts:** The database runs on Neon Postgres (free tier), which scales to zero after 5 minutes of inactivity. The first request after idle may take a few seconds while Neon wakes compute.
- **Grace period rule (`RENT_GRACE_PERIOD_DAYS = 3`):** Rent is due on the **1st of each month**, with a **3-day grace period** (days 1–3). On days 1–3, unpaid/underpaid units show as *Due / Underpaid (Grace period)*; starting on the **4th of the month** (Dec 4+ UTC), the 4 seeded unpaid/underpaid active units (`103`, `104`, `201`, `203`) count as overdue on the dashboard and appear in the Alerts nav badge.

## Demo credentials

| Role | Email | Password |
|------|-------|----------|
| Property Manager | `manager@demo.com` | `DemoManager123!` |
| Maintenance Contractor (1) | `contractor1@demo.com` | `DemoContractor123!` |
| Maintenance Contractor (2) | `contractor2@demo.com` | `DemoContractor123!` |
| Maintenance Contractor (3) | `contractor3@demo.com` | `DemoContractor123!` |

## Stack

| Layer | What you used | Why |
|-------|---------------|-----|
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Recharts | Server-rendered auth gates with interactive client workflows and an 8-week Recharts bar chart in a single codebase. |
| Backend | Next.js API Route Handlers, Drizzle ORM, `bcryptjs`, `jose` | Shared TypeScript types across UI and API, HTTP-only HS256 session cookies, and SQL transactions for state transitions and audit events. |
| Database | Neon Lakebase Postgres (`@neondatabase/serverless` WebSocket `Pool`) | Free-tier serverless Postgres supporting DB-level `CHECK` / `UNIQUE` / FK constraints and interactive transactions. |
| Hosting | Vercel Hobby | Zero-config GitHub-integrated deployments for Next.js on the free tier. |

## Goal checklist

Mark each honestly. Partial is fine — say what is partial.

| # | Goal | Status | Notes |
|---|------|--------|-------|
| 1 | Accounts and roles | Done | Email/password login (`bcryptjs` + HTTP-only `jose` JWT). Server `requireRole("manager")` enforces `403` on units, rent, dashboard, alerts, and contractor assignments; contractors are scoped strictly to assigned requests. |
| 2 | Units | Done | Manager-only CRUD, rent payment logging (`amount` + `YYYY-MM`), 3-day grace period overdue calculation, and soft archive/restore via `archived_at` preserving payment and request history. |
| 3 | Maintenance requests | Done | Requests belong to 1 unit (`NOT NULL` FK), carry description & priority, can be created/edited by managers or contractors (never assigning contractors via edit), and appear on `/units/[id]`. |
| 4 | Maintenance request lifecycle with rules | Done | Server-enforced `reported -> triaged -> scheduled -> resolved` state machine inside `db.transaction`; rejects `triaged -> scheduled` with 0 assigned contractors (`400`), reopens `resolved -> triaged` only, and explains illegal transitions. |
| 5 | Assignment | Done | M:N `request_assignments(request_id, contractor_id)` composite PK; manager-only assign/unassign logging timeline events; contractors see one unified cross-unit list of their assigned requests at `/requests`. |
| 6 | Finding requests | Done | 100% server-side SQL `ILIKE` search, `unitId`/`status`/`contractorId`/`priority` filters, SQL sorting (`created_at`, `priority`, `status`), and `LIMIT`/`OFFSET` pagination with `totalCount`, scoped by role. |
| 7 | Acting on rent for many units at once | Done | Manager-only `POST /api/rent/bulk` records valid rows in a transaction and returns a per-row `matched`/`underpaid`/`overpaid`/`unmatched` report; `GET /api/rent/export` downloads current rent roll CSV. |
| 8 | Dashboard | Done | Manager-only `/dashboard` displays the 4 headline KPIs, status & contractor breakdowns, and a Recharts bar chart of requests resolved per week over the last 8 weeks. |
| 9 | History you cannot rewrite | Done | Strictly append-only `request_events` logging creation, status changes (old/new/actor), contractor assignments/unassignments, and notes, with zero edit/delete endpoints or UI controls. |
| 10 | Rent alerts | Done | Active units unmatched after the 3-day grace period appear on `/alerts` with a live manager nav count badge; dismissing saves `(unit_id, billing_month)` in `rent_alert_dismissals` so alerts return automatically in later unpaid months. |

## How much time did you actually spend?

~5.6 hours active coding, live verification, and documentation across 4 sessions (vs. the 12-hour budget).

## What would you do next, with another 12 hours?

- Add an automated Vitest + Playwright test suite in CI covering RBAC boundaries, lifecycle transitions, and monthly alert rollover so regressions are caught before deploy.
- Add a Postgres `pg_trgm` GIN trigram index on `maintenance_requests.description` and switch `/api/requests` from `OFFSET` pagination to keyset cursor pagination for 100x scale.
- Allow per-unit configurable grace periods / lease start dates and support photo attachments on maintenance requests.

## What are you least happy with in this codebase, and why?

- `src/lib/rent.ts` and `src/lib/audit.ts` mix pure domain helpers (like currency/status math and query parsing) with Drizzle database queries in the same files; splitting pure domain logic from DB repository functions would make unit testing cleaner and decouple server modules from client-imported types.
- The CSV export button on `/units` exports only the active current billing month without a UI month selector (though `GET /api/rent/export?billingMonth=YYYY-MM` supports it on the backend), and automated verification currently runs via scripted `curl`/`tsx` checks rather than committed CI test files.
