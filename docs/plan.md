# Plan

## Session split

- **Session 1 (Setup & Data Foundation):** Git/GitHub baseline, Next.js + TypeScript + Tailwind scaffold, Neon Postgres + Drizzle schema, idempotent demo seed script.
- **Session 2 (Auth & Early Deployment):** Email/password auth + server-side RBAC, early Vercel Hobby deployment wired to Neon.
- **Session 3 (Core Workflows):** Units/rent payments/soft archive, maintenance lifecycle state machine + immutable timeline, M:N contractor assignments, server-side search/filters/sorting/pagination.
- **Session 4 (Reporting, Alerts & Polish):** Bulk rent recording + CSV rent roll export, portfolio dashboard + 8-week Recharts chart, overdue rent alerts + monthly dismissal, live QA & documentation audit.

## Build order and rationale

1. **Repo & Next.js scaffold first** so incremental commits capture the entire build cleanly.
2. **Relational Postgres schema + idempotent demo seed** before UI so DB constraints (`NOT NULL`, `CHECK`, composite keys, `UNIQUE`) and realistic test data exist from day one.
3. **Auth + RBAC + early Vercel deploy** next so role enforcement is baked into every subsequent API route and deployment issues never surface at the deadline.
4. **Core domain features** (units -> requests/lifecycle -> assignments -> server-side search) followed by **reporting/aggregation features** (bulk rent/CSV -> dashboard -> alerts), finishing with end-to-end live testing.

## Estimated vs. actual time

- **Total budget:** ~12h across 4 sessions
- **Session 1 progress (2026-12-01):**
  - Step 0 (Repo & GitHub setup): est. 0.25h | actual ~0.15h
  - Step 1 (Next.js + TypeScript + Tailwind scaffold): est. 0.50h | actual ~0.25h
  - Step 2 (Neon Postgres + Drizzle schema + health check): est. 0.75h | actual ~0.60h
  - Step 3 (Idempotent demo seed script): est. 0.50h | actual ~0.35h
- **Session 2 progress (2026-12-02):**
  - Step 4 (Email/password auth + server-side RBAC): est. 1.00h | actual ~0.50h
  - Step 5 (Early Vercel Hobby deployment + live verification, 2026-12-03): est. 0.50h | actual ~0.25h — live at https://property-rental-maintenance.vercel.app
- **Session 3 progress (2026-12-03):**
  - Step 6 (Units CRUD, rent payments & soft archiving): est. 1.50h | actual ~0.75h
  - Step 7 (Maintenance requests, lifecycle state machine & immutable timeline): est. 2.00h | actual ~0.85h
  - Step 8 (M:N contractor assignments & unified cross-unit requests list): est. 1.00h | actual ~0.50h
  - Step 9 (Server-side search, filters, sorting & pagination): est. 1.25h | actual ~0.55h
- **Session 4 progress (2026-12-03):**
  - Step 10 (Bulk monthly rent recording & CSV rent roll export): est. 1.25h | actual ~0.50h
  - Step 11 (Portfolio dashboard KPIs, breakdowns & 8-week Recharts chart): est. 1.25h | actual ~0.45h
  - Step 12 (Overdue rent alerts, nav badge & monthly dismissal): est. 1.00h | actual ~0.40h
  - Step 13 (Final live QA, docs audit & `SUBMISSION.md`): est. 0.75h | actual ~0.45h
- **Total active time:** ~5.60h across 4 sessions (within the ~12h budget)

## What was cut

- All optional stretch ideas from `README.md` (tenant portal, photo uploads, lease renewal reminders, contractor ratings, preventive maintenance, multi-owner portfolios, late-fee automation, utility billing, move-in/out checklists) were deliberately cut from scope so all effort goes into the 10 mandatory goals and thorough documentation.
