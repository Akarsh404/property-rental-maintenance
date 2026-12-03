# Architecture

## Moving pieces and how they communicate

- **Browser Client (React Client Components):** Renders interactive forms, filters, dashboards, and charts; submits mutations via `fetch` to same-origin `/api/*` Route Handlers carrying the HTTP-only session cookie automatically.
- **Next.js App Router Server (Server Components + Route Handlers):** Server Components check the session cookie (`getSession()`) and query data for initial page renders; `/api/*` Route Handlers enforce authentication (`401`), role authorization (`403`), and business rules before running Drizzle queries/transactions.
- **Shared Domain Logic (`src/lib/`):** TypeScript modules encapsulating auth/RBAC (`auth.ts`), rent grace-period & alert calculations (`rent.ts`), maintenance lifecycle rules (`lifecycle.ts`), audit/search queries (`audit.ts`), and dashboard aggregations (`dashboard.ts`).
- **Neon Postgres (`src/db/`):** Stores all 7 relational tables accessed via Drizzle ORM over `@neondatabase/serverless` WebSocket `Pool`.

## Where each piece runs

- **Browser:** Client Components (`LoginForm`, `LogoutButton`, interactive forms, Recharts chart) in the user's browser.
- **Vercel Serverless Runtime (Node.js):** Next.js Server Components (`(protected)/layout.tsx`, pages) and API Route Handlers (`src/app/api/**`).
- **Neon Managed Cloud (AWS `us-east-2`):** Lakebase Postgres database with PgBouncer pooling and scale-to-zero compute.

## Representative end-to-end request path

Action: **Transitioning a maintenance request to `scheduled` (`POST /api/requests/[id]/transition`)**
1. **Browser (`RequestDetailClient`):** User clicks **Move to Scheduled**; browser sends `POST /api/requests/4/transition` with JSON `{ status: "scheduled", note }` and the HTTP-only `prm_session` cookie.
2. **Route Handler + Auth (`src/app/api/requests/[id]/transition/route.ts`, `src/lib/auth.ts`):** Calls `requireAuth()`, verifies the HS256 JWT with `SESSION_SECRET`, and reloads the user's current `role` from Postgres (`401` if unauthenticated).
3. **Transaction & Authorization (`db.transaction` -> Neon Postgres):** Loads the `maintenance_requests` row (`404` if missing) and all rows in `request_assignments` for that `request_id`. If the caller is a `contractor` and not in `request_assignments`, returns `403`.
4. **Domain Validation (`src/lib/lifecycle.ts`):** Calls `validateStatusTransition()` confirming `currentStatus -> nextStatus` is allowed and `assignedContractorCount >= 1` for `scheduled` (`400` with explanatory message if rejected).
5. **Atomic Write (`src/lib/audit.ts`):** Updates `maintenance_requests.status` and `updated_at`, and inserts a `status_changed` row (`old_value`, `new_value`, `actor_id`, `note`) into append-only `request_events` within the same transaction.
6. **UI Sync:** Route returns `200 { request }`, and `RequestDetailClient` re-fetches `/api/requests/4` and calls `router.refresh()` so the updated status badge and immutable timeline entry appear immediately.

## What we decided not to build

- Separate backend service/repo (kept one Next.js TypeScript codebase to avoid CORS and schema drift).
- External auth SaaS / OAuth providers (kept simple email + password so both demo roles work seamlessly with seeded accounts).
- Background job queues, Redis cache, or WebSocket push servers (portfolio scale fits direct SQL queries; optional stretch features like tenant portal, photo uploads, late fees, and utility billing were excluded).
