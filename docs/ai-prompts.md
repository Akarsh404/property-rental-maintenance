# AI prompts

The prompts you actually used, in the order you used them, grouped by what you were trying to achieve. For each significant one: what you asked, what you got back, and what you had to correct.

Include at least one prompt that produced something wrong, and what you did about it.

If you did not use AI at all, say so here, and describe your process instead.

## Step 0 & Step 1 — Repo baseline and Next.js App Router scaffold

### Prompt
Step-by-step human-in-the-loop build prompts: initialize Git without committing secrets or `.DS_Store`, connect the public GitHub repository, and scaffold a TypeScript + Tailwind Next.js App Router app without overwriting `README.md`, `SUBMISSION.md`, or `docs/`.

### What you got
`.gitignore`, baseline commit (`f04f0e9`), `package.json` (`next` 16.4.6, `react` 19.3.1, `tailwindcss` 4.3.5), `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `eslint.config.mjs`, `.env.example`, and starter `src/app/` files verified with `next build`, `tsc --noEmit`, `eslint`, and local `next dev`.

### What you corrected
Scaffolded Next.js files directly instead of running `create-next-app` so existing starter docs (`README.md`, `SUBMISSION.md`, `docs/`) were preserved untouched; configured ESLint v9 flat config for `eslint-config-next` 16; bypassed a local `~/.npm/_cacache` permission conflict via `npm_config_cache=/tmp/npm-cache` during dev dependency installation.

## Step 2 — Neon Postgres schema, Drizzle setup, and live health check

### Prompt
Define the 7-table Postgres schema in Drizzle ORM (`users`, `units`, `rent_payments`, `maintenance_requests`, `request_assignments`, `request_events`, `rent_alert_dismissals`) with DB-level constraints, set up Neon via CLI/env vars, push the schema, and verify `/api/health` works end to end against Neon.

### What you got
`src/db/schema.ts`, `src/db/index.ts` (`@neondatabase/serverless` `Pool`), `drizzle.config.ts`, `drizzle/0000_init.sql`, and `/api/health` returning `{"ok":true,"database":"connected","tableCount":7}` after pushing to Neon.

### What you corrected
`npm install drizzle-orm` initially pruned `devDependencies` because the committed `package.json` had dropped them, so we restored all Next.js/TypeScript/Tailwind/ESLint dev packages; `neon init` also failed on an expired CLI OAuth token (`invalid_grant`), so we configured `.env.local` directly with the supplied `DATABASE_URL` and updated `drizzle.config.ts` to prefer `DATABASE_URL_UNPOOLED` for migrations per the `neon-postgres` skill.
