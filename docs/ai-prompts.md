# AI prompts

Prompts used to build the app, grouped chronologically by task, along with real bugs/mismatches hit along the way and how they were fixed.

## 1. Neon Postgres schema & idempotent demo seed

### Prompt
Set up Drizzle ORM with Neon Postgres (`@neondatabase/serverless`) for our 7 tables: `users`, `units`, `rent_payments`, `maintenance_requests`, `request_assignments`, `request_events`, and `rent_alert_dismissals`. Enforce positive integer cents and `YYYY-MM` formatting in Postgres, then write an idempotent `db:seed` script with 1 manager (`manager@demo.com`), 3 contractors, 10 units (paid, underpaid, overdue, and 2 archived), and maintenance requests whose resolved dates span the last 8 weeks.

### What went wrong & how we fixed it
Running `npm install drizzle-orm` pruned our Next.js/TypeScript/Tailwind/ESLint `devDependencies` because the prior commit of `package.json` had dropped them, and `drizzle.config.ts` initially read only `DATABASE_URL` instead of preferring `DATABASE_URL_UNPOOLED` for schema migrations as recommended by the `neon-postgres` skill. We restored all `devDependencies` in `package.json`, updated `drizzle.config.ts` to prefer `DATABASE_URL_UNPOOLED`, pushed the schema to Neon, and verified running `npm run db:seed` twice produces identical row counts across all 7 tables.

## 2. Custom cookie auth & server-side manager/contractor RBAC

### Prompt
Implement email/password login (`bcryptjs`) with HS256 signed HTTP-only cookies (`jose`), `/login`, a protected layout shell, and `requireAuth()` / `requireRole("manager")` guards so contractors can only view/update requests assigned to them and receive `403` on units, rent, alerts, dashboard, and contractor assignment endpoints.

### What went wrong & how we fixed it
Two bugs surfaced during build and live verification: moving `src/app/page.tsx` into `src/app/(protected)/page.tsx` left stale paths in `.next/types/validator.ts` that broke `npx tsc --noEmit`, and setting `secure: process.env.NODE_ENV === "production"` on the session cookie prevented `npm run start` over local `http://localhost:3000` from storing cookies in `curl`. We fixed both by regenerating route types (`npx next typegen`) before typechecking and deriving the cookie `secure` flag from `x-forwarded-proto` / `request.url` (`isHttpsRequest`) so both Vercel HTTPS and local HTTP work cleanly.

## 3. Maintenance request lifecycle, M:N assignments & append-only timeline

### Prompt
Build maintenance request creation (`POST`), detail view (`/requests/[id]`), description/priority editing, manager-only M:N contractor assignments (`request_assignments`), server-enforced lifecycle transitions (`reported -> triaged -> scheduled -> resolved`, reopen to `triaged`, reject `scheduled` if 0 contractors are assigned), and an immutable `request_events` timeline with zero edit or delete paths.

### What we tightened
To prevent clients from bypassing lifecycle validation or manager-only assignment controls through the generic edit route, `PATCH /api/requests/[id]` explicitly rejects payloads containing `contractorIds` or `status` with `400`, forcing transitions through a `db.transaction` in `POST /api/requests/[id]/transition` that logs `status_changed` atomically.

## 4. Server-side search/pagination, bulk rent CSV, dashboard & overdue alerts

### Prompt
Add SQL `ILIKE` search, unit/status/priority/contractor filters, sorting, and `LIMIT/OFFSET` pagination on `/api/requests`; bulk monthly rent classification (`matched`/`underpaid`/`overpaid`/`unmatched`) and CSV rent roll export; the manager dashboard with a Recharts 8-week resolved chart; and overdue rent alerts with a nav badge and per-month dismissals that reappear in later unpaid months.

### What we adjusted
In Step 11, we replaced the Step 4 shared `/` Overview landing screen with role-based redirects (`/` -> `/dashboard` for managers, `/requests` for contractors) so users land straight on their main workspace. In `ResolvedChart.tsx`, we used `useSyncExternalStore` to defer Recharts rendering until client mount, avoiding both React 19 ESLint hook warnings and SSR container-size warnings.
