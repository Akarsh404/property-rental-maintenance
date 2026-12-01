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
