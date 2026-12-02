# Architecture

## Moving pieces and how they communicate

- **Browser Client (React Client Components):** Renders interactive forms, filters, dashboards, and charts; submits mutations via `fetch` to same-origin `/api/*` Route Handlers carrying the HTTP-only session cookie automatically.
- **Next.js App Router Server (Server Components + Route Handlers):** Server Components check the session cookie (`getSession()`) and query data for initial page renders; `/api/*` Route Handlers enforce authentication (`401`), role authorization (`403`), and business rules before running Drizzle queries/transactions.
- **Shared Domain Logic (`src/lib/`):** Pure TypeScript modules for auth/RBAC (`auth.ts`) and upcoming domain rules (rent overdue math, maintenance lifecycle transitions, audit logging).
- **Neon Postgres (`src/db/`):** Stores all 7 relational tables accessed via Drizzle ORM over `@neondatabase/serverless` WebSocket `Pool`.

## Where each piece runs

- **Browser:** Client Components (`LoginForm`, `LogoutButton`, interactive forms, Recharts chart) in the user's browser.
- **Vercel Serverless Runtime (Node.js):** Next.js Server Components (`(protected)/layout.tsx`, pages) and API Route Handlers (`src/app/api/**`).
- **Neon Managed Cloud (AWS `us-east-2`):** Lakebase Postgres database with PgBouncer pooling and scale-to-zero compute.

## Representative end-to-end request path

- *(To be documented in detail after building the maintenance lifecycle & audit transaction flow in Step 7.)*

## What we decided not to build

- Separate backend service/repo (kept one Next.js TypeScript codebase to avoid CORS and schema drift).
- External auth SaaS / OAuth providers (kept simple email + password so both demo roles work seamlessly with seeded accounts).
- Background job queues, Redis cache, or WebSocket push servers (portfolio scale fits direct SQL queries; optional stretch features like tenant portal, photo uploads, late fees, and utility billing were excluded).
