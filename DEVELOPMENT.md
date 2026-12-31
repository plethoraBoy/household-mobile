# Development

## Prerequisites

- Node.js 20+ (Node 24 used in this environment)
- pnpm (workspace uses pnpm)
- Rust toolchain for Tauri desktop builds (optional)

## Install

```bash
pnpm install
```

## Run

```bash
pnpm dev        # web + api
pnpm dev:web    # http://localhost:3000
pnpm dev:api    # http://localhost:4000
```

## Build

```bash
pnpm build
```

Web static export output: `apps/web/out` (used by Tauri).

## Tests / checks

- `pnpm test` — shared-package unit tests (schemas, integer-minor finance helpers, budgets, recurrence incl. month-end clamping, expense-sharing balances) plus web Vitest suites.
- `pnpm test:e2e` — Playwright: onboarding, module registry, mobile floating nav (360/390px projects), assistant composer, 320px overflow, and the new-module journeys in `e2e/newmodules.spec.ts` (pantry → shopping, meal plan, maintenance, sharing, CSV download, dashboard KPIs/search).
- `pnpm build` — production Next.js build.

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
```

Playwright first-time setup:
```bash
pnpm --filter @household/web exec playwright install
```

## Tauri

```bash
pnpm tauri:dev
pnpm tauri:build
```

Tauri config: `src-tauri/tauri.conf.json`.

## Environment variables

See `.env.example`. Key ones:
- `NEXT_PUBLIC_API_URL` — enables web->API sync calls
- `GOOGLE_CLIENT_ID/SECRET` — enables Google OAuth (API)
- `OPENAI_API_KEY` / `OPENAI_MODEL` — enables the server AI provider adapter (`POST /api/ai/command`)
- `DATABASE_URL` — enables persistent Postgres storage + real sessions/memberships on the API (in-memory dev store otherwise)
- `AUTH_REQUIRED=true` — forces session auth on the API even without Google credentials

## Demo data

First run creates **no** data — onboarding creates your real household. The Maple Street sample is created only via onboarding → "Explore sample household" (`apps/web/src/lib/seed.ts`, household `hh_maple`, `isDemo: true`). Settings → "Reset demo data" reseeds only the demo household; real households are never touched.

## Project conventions

- TypeScript strict.
- Money stored as integer minor units.
- Mutations go through `apps/web/src/lib/services.ts` (local DB + sync queue + activity log).
- No Next API routes for core app behavior (Tauri/static compatible).

## Known follow-ups

- Conflict-resolution UI for preserved sync conflicts (currently: preserved + counted, whole-row last-writer-wins).
- Field-level sync merge.
- Add Tauri SQLite adapter (tauri-plugin-sql) for native persistence.
- Gmail/carrier provider adapters with real credentials (currently honest not-configured states).
- Server-side scheduled notification jobs (client-side sweeps are scheduled in-app; push sending exists server-side).

## Full verification (matches CI)

```bash
pnpm ci:verify   # lint (all workspaces) + typecheck + unit/API tests + Playwright + builds
```