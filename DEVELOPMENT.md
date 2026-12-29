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
- `OPENAI_API_KEY` — enables server AI provider (scaffold)

## Demo data

Seeded automatically on first run (`apps/web/src/lib/seed.ts`). Reset via Settings → Reset demo data.

## Project conventions

- TypeScript strict.
- Money stored as integer minor units.
- Mutations go through `apps/web/src/lib/services.ts` (local DB + sync queue + activity log).
- No Next API routes for core app behavior (Tauri/static compatible).

## Known follow-ups

- Add Postgres migrations + real auth sessions.
- Add real sync conflict resolution UI and server merge logic.
- Add Tauri SQLite adapter (tauri-plugin-sql) for native persistence.
- Add Playwright browser install in CI and expand E2E coverage.
- Wire real AI provider tool-calling (no quota or usage limit).
- Implement Gmail/carrier/OCR provider adapters with credentials.