# Decisions

Log the decisions that actually shaped this codebase — the ones where a real alternative existed and
you picked one. At least five entries. For each: what you chose, what you rejected, and why. At least
one entry must be a decision you later reversed — say what changed your mind. It can be any entry
below, not necessarily the last one; add a **Later reversed:** line to whichever one it is.

## Decision 1

- **Chose:** Single-repository Next.js App Router (TypeScript + Tailwind CSS) with Route Handlers (`src/app/api/*`) deployed on Vercel Hobby.
- **Rejected:** Separate React/Vite SPA on Vercel talking to a standalone Express or FastAPI backend on Render.
- **Why:** A single TypeScript codebase lets Drizzle database queries, server validation, and UI components share exact types with zero API contract drift. Same-origin HTTP-only session cookies also work out of the box without cross-origin CORS or third-party cookie issues, and one deployment target reduces operational overhead within the ~12-hour budget.

## Decision 2

- **Chose:** Neon Postgres with Drizzle ORM (`@neondatabase/serverless` WebSocket `Pool`) and integer cents (`monthly_rent_cents`, `amount_cents`) for all currency values.
- **Rejected:** SQLite/local file DB (ephemeral on Vercel serverless), `DECIMAL`/`FLOAT` money columns, and HTTP-only single-query Neon driver without interactive transaction support.
- **Why:** Free-tier Neon Postgres persists cleanly across Vercel serverless deployments and scales to zero when idle. Storing money as positive integer cents prevents floating-point rounding discrepancies in payment matching (`matched` vs. `underpaid` vs. `overpaid`). Using `@neondatabase/serverless` `Pool` keeps serverless cold-start compatibility while still supporting interactive SQL transactions for atomic request + audit-event writes.

## Decision 3

- **Chose:** Custom email + password authentication using `bcryptjs` password hashes and `jose` HS256-signed HTTP-only session cookies, paired with server-side `requireAuth`/`requireRole` helpers.
- **Rejected:** Third-party auth providers (Clerk, Auth0, Supabase Auth) or Managed Better Auth setup, and client-side `localStorage` tokens.
- **Why:** Email/password with seeded accounts (`manager@demo.com`, `contractor1@demo.com`, etc.) keeps reviewer testing frictionless with zero external auth setup or email verification flows, while keeping 100% of RBAC enforcement inside our own Postgres user table and server route handlers. HTTP-only `SameSite=Lax` cookies prevent token theft via JavaScript.

## Decision 4

- **Chose:** Soft-archiving units with a nullable `archived_at` timestamp (`ON DELETE restrict` on child tables) and a server-defined 3-day rent grace period (`RENT_GRACE_PERIOD_DAYS = 3`: due on the 1st, overdue starting day 4).
- **Rejected:** Hard-deleting units or moving archived records into separate archive tables, and a hardcoded `is_overdue` boolean column on `units`.
- **Why:** `archived_at` preserves referential integrity with historical `rent_payments` and `maintenance_requests` while making restore trivial and excluding archived units from active queries with a single `archived_at IS NULL` filter. Computing overdue status dynamically from `rent_payments` sums and the current date avoids stale nightly cron state—once a payment lands or a new month begins, overdue status updates immediately.

## Decision 5

- **Chose:** Server-side status transition endpoint (`POST /api/requests/[id]/transition`) running inside a SQL transaction alongside a strictly append-only `request_events` table (zero update/delete routes or UI actions).
- **Rejected:** Allowing arbitrary `status` edits inside `PATCH /api/requests/[id]`, or keeping only a mutable `notes` text field / `updated_at` timestamp without an event log.
- **Why:** Isolating transitions behind `validateStatusTransition()` inside a transaction guarantees a request cannot enter `scheduled` without an assigned contractor or jump from `resolved` back to `reported`. Making `request_events` append-only at both the API and UI layers guarantees no one—including managers—can alter historical audit records.

## Decision 6

- **Chose:** Built a shared `/` Overview landing screen (`src/app/(protected)/page.tsx`) with an `Overview` tab in the top navigation bar (commit `d45ee19`).
- **Rejected:** Role-specific redirects directly from `/` to `/dashboard` or `/requests` on initial login.
- **Why:** Having a shared `/` welcome screen let us verify both roles and protected layout auth early before `/dashboard` and `/requests` were built.
- **Later reversed:** Once both role workspaces were complete in Step 11 (commit `d818fbd`), we replaced the shared `/` Overview page with immediate server-side role redirects (`/` -> `/dashboard` for managers, `/` -> `/requests` for contractors) and removed the extra `Overview` nav link so every user lands directly on their primary operational view.
