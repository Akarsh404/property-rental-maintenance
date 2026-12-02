# Schema

## Tables and columns

- **`users`**: `id` (`serial` PK), `email` (`text` NOT NULL UNIQUE), `password_hash` (`text` NOT NULL), `name` (`text` NOT NULL), `role` (`user_role` enum `'manager' | 'contractor'` NOT NULL), `created_at` (`timestamptz` NOT NULL DEFAULT now).
- **`units`**: `id` (`serial` PK), `unit_number` (`text` NOT NULL UNIQUE), `address` (`text` NOT NULL), `monthly_rent_cents` (`integer` NOT NULL, `CHECK > 0`), `tenant_name` (`text` NOT NULL), `archived_at` (`timestamptz` nullable), `created_at` (`timestamptz` NOT NULL DEFAULT now).
- **`rent_payments`**: `id` (`serial` PK), `unit_id` (`integer` NOT NULL FK -> `units.id`), `amount_cents` (`integer` NOT NULL, `CHECK > 0`), `billing_month` (`text` NOT NULL, `CHECK ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`), `paid_at` (`timestamptz` NOT NULL DEFAULT now), `recorded_by` (`integer` NOT NULL FK -> `users.id`).
- **`maintenance_requests`**: `id` (`serial` PK), `unit_id` (`integer` NOT NULL FK -> `units.id`), `description` (`text` NOT NULL), `priority` (`request_priority` enum `'low' | 'medium' | 'high' | 'urgent'` NOT NULL DEFAULT `'medium'`), `status` (`request_status` enum `'reported' | 'triaged' | 'scheduled' | 'resolved'` NOT NULL DEFAULT `'reported'`), `created_by` (`integer` NOT NULL FK -> `users.id`), `created_at` (`timestamptz` NOT NULL DEFAULT now), `updated_at` (`timestamptz` NOT NULL DEFAULT now).
- **`request_assignments`**: `request_id` (`integer` NOT NULL FK -> `maintenance_requests.id` ON DELETE CASCADE), `contractor_id` (`integer` NOT NULL FK -> `users.id`), `assigned_at` (`timestamptz` NOT NULL DEFAULT now). Composite PK `(request_id, contractor_id)`.
- **`request_events`**: `id` (`serial` PK), `request_id` (`integer` NOT NULL FK -> `maintenance_requests.id`), `actor_id` (`integer` NOT NULL FK -> `users.id`), `event_type` (`request_event_type` enum `'created' | 'status_changed' | 'contractor_assigned' | 'contractor_unassigned' | 'note_added'` NOT NULL), `old_value` (`text` nullable), `new_value` (`text` nullable), `note` (`text` nullable), `created_at` (`timestamptz` NOT NULL DEFAULT now).
- **`rent_alert_dismissals`**: `id` (`serial` PK), `unit_id` (`integer` NOT NULL FK -> `units.id`), `billing_month` (`text` NOT NULL, `CHECK ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`), `dismissed_by` (`integer` NOT NULL FK -> `users.id`), `dismissed_at` (`timestamptz` NOT NULL DEFAULT now). Unique index `(unit_id, billing_month)`.

## Relationships (1:N vs. M:N)

- **One-to-many (1:N):**
  - `units` -> `rent_payments` (`unit_id`)
  - `units` -> `maintenance_requests` (`unit_id`)
  - `units` -> `rent_alert_dismissals` (`unit_id`)
  - `maintenance_requests` -> `request_events` (`request_id`)
  - `users` -> `rent_payments` (`recorded_by`), `maintenance_requests` (`created_by`), `request_events` (`actor_id`), `rent_alert_dismissals` (`dismissed_by`)
- **Many-to-many (M:N):**
  - `maintenance_requests` <-> `users` (contractors) via `request_assignments(request_id, contractor_id)`.

## Database vs. application constraints

- **Enforced in Postgres:** Primary keys, composite PK preventing duplicate contractor assignments, `UNIQUE` constraints (`users.email`, `units.unit_number`, `(unit_id, billing_month)` alert dismissals), `NOT NULL` columns, foreign keys (`ON DELETE restrict` to prevent destroying financial/audit history), enum domains, `monthly_rent_cents > 0`, `amount_cents > 0`, and `YYYY-MM` billing month format. Putting structural invariants in Postgres guarantees consistency regardless of caller or script.
- **Enforced in application code:** Role-based permissions (managers vs. contractors), transition state machine (`triaged -> scheduled` requiring >= 1 assigned contractor; `resolved -> triaged`), append-only guarantees (no update/delete API routes on `request_events`), and rent grace-period/underpaid calculations. Cross-row rules and authorization depend on request actor and business workflow, which are cleaner and produce clearer HTTP error messages in TypeScript route handlers/transactions.

## Deliberate denormalization

- `units.tenant_name` lives directly on `units` instead of a separate `tenants` / `leases` table because the system tracks current tenant per unit without multi-tenant lease history.
- `maintenance_requests.status` and `updated_at` store current request state alongside the append-only `request_events` log so list, filter, and dashboard queries don't have to replay event rows on every read.

## What breaks first at 100x the data

- *(Preliminary — to be expanded after implementing server-side search, sorting, and pagination in Step 9.)*
