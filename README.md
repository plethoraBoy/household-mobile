# Shared Household & Life OS (Maple Street)

A local-first Shared Household & Life OS for managing a household's calendar, chores, shopping, finances, notes, recipes, trips, tickets, packages, and AI-assisted planning.

**Product philosophy:** One home. Everyone connected. Everything organised.

## What’s implemented (this workspace)

- **Next.js web app** (`apps/web`) with warm, frosted-card UI matching the reference direction (light + dark theme, responsive).
- **Onboarding wizard** (dark obsidian/amber flow): Profile & House Identity, Monthly Money Setup, Chores Picker, Shopping List Picker, Tab Customizer, Summary/Ready screen. First-time shows wizard; returning users skip to Today. “Re-run setup / Edit House” in Settings.
- **Core screens:** Today, Calendar, House, Board (Kanban, local-first), module screens (Money, Bills, Budgets, Savings Plans, Chores, Shopping, Notes, Recipes, Trips, Tickets, Packages, Activity).
- **Real local persistence:** IndexedDB (Dexie) with repository/service layer, sync queue, activity log.
- **Local-first behavior:** works without Google login/cloud. Mutations persist locally and enqueue sync ops.
- **Board UI fallback:** drag-and-drop columns (Inbox/Scheduled/In Progress/Waiting/Bills Due/Done) updating real records.
- **Encrypted backup/export/import:** AES-256-GCM + PBKDF2-SHA256 passphrase-derived key, versioned `.backup` envelope.
- **AI composer:** persistent bottom composer with deterministic local intent parsing (events, chores, shopping, bills, expenses, notes, queries). Quota counter stored locally. BYOK/provider hooks documented.
- **API service** (`apps/api`): health, auth status/placeholders, sync push/pull endpoints (demo in-memory store), AI endpoint placeholder.
- **Tauri v2 shell** (`src-tauri`): desktop wrapper config for the web frontend.
- **Shared domain package** (`packages/shared`): types + Zod schemas + money helpers.
- **Tests:** shared unit tests (node test), web unit tests (Vitest), Playwright smoke test config.

## Monorepo structure

```
apps/
  web/        # Next.js (App Router, static export compatible) frontend
  api/        # Express/TypeScript API (auth/sync/AI scaffolding)
packages/
  shared/     # Shared types, Zod schemas, utilities
src-tauri/    # Tauri v2 Rust shell
```

## Quick start

### Prerequisites
- Node.js 20+ (tested with Node 24)
- pnpm 9+ (tested with pnpm 10/12)
- Rust toolchain (for Tauri desktop build) — optional for web-only dev

### Install
```bash
pnpm install
```

### Run (web + api)
```bash
pnpm dev
```
- Web: http://localhost:3000
- API: http://localhost:4000/api/health

### Run individually
```bash
pnpm dev:web
pnpm dev:api
```

## Verification commands

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e   # requires Playwright browsers installed
```

Rust (Tauri shell):
```bash
cd src-tauri
cargo fmt --check
cargo clippy --all-targets --all-features -- -D warnings
cargo test
```

## Environment

Copy `.env.example` values into the appropriate env files (see `DEVELOPMENT.md`). The app runs fully without cloud credentials.

## Demo

On first load the app seeds a realistic “Maple Street” household (members, events, chores, shopping, bills, transactions, budgets, savings, trip, ticket, package, activity). Use **Settings → Reset demo data** to reseed.

## Notes on external integrations

- **Google OAuth**: optional. App works in local mode without it. Configure API env vars to enable.
- **Cloud sync**: local-first queue works now; API sync endpoints accept/persist ops in demo mode. Configure `NEXT_PUBLIC_API_URL` and real DB for production sync.
- **AI providers / BYOK**: local deterministic parser works offline. Server/provider adapters are scaffolded; add keys/config to enable model-backed AI.
- **OCR / Gmail / carrier tracking**: UI/flows and adapters are scaffolded; production connectors require provider credentials.

See the docs in this folder for details.