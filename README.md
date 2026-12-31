# Shared Household & Life OS (Maple Street)

A local-first Shared Household & Life OS for managing a household's calendar, chores, shopping, finances, notes, recipes, trips, tickets, packages, and AI-assisted planning.

**Product philosophy:** One home. Everyone connected. Everything organised.

## What’s implemented (this workspace)

Everything below is available to everyone for free — there are no premium features, subscriptions, paywalls, locked modules or usage limits anywhere in the app.

- **Today dashboard (command centre):** time-aware greeting, date + household name, member filter (Everyone / individual), search, notifications/settings/privacy/quick-add, clickable KPI cards, schedule & up-next with countdown, chores completable inline, events editable inline, financial overview (income vs expenses chart, spending by category, this-week chart, budgets), shopping overview + quick-add, pantry watch, savings goals, upcoming trips/tickets/packages/maintenance, recent activity feed. Widgets can be shown/hidden and reordered; preferences persist locally.
- **Money:** transactions, bills (paying a bill creates exactly one matching transaction, atomically and idempotently; recurring bills schedule their next occurrence), budgets (recalculated from eligible non-deleted expenses), savings goals. All money is stored as integer minor units in the household currency; amounts are masked in privacy mode; no balance is invented when no income is logged.
- **Home management:** Pantry inventory (stock, low-stock alerts, expiry, add low-stock items to shopping), Weekly Meal Planner (breakfast/lunch/snacks/dinner, linked recipes, generates a shopping list skipping ingredients already in the pantry), Home Upkeep/assets (warranty & service reminders, service history), Document Vault (PDF/image/text/CSV up to 5 MB stored only on this device; executables rejected), Household Expense Sharing (split expenses, who-owes-whom balances, settlements), Reports (CSV exports: transactions, monthly summary, chores, shopping, budgets, savings, pantry, activity).
- **Validation:** shared strict Zod schemas validate every create/update in the service layer; forms show friendly inline errors (e.g. “Amount must be greater than zero”, “End time must be later than start time”), disable submit while saving and prevent double submission.
- Global search across chores, shopping, events, notes, recipes, bills, transactions, trips, packages and pantry items.

### Mobile navigation
A fixed floating bottom nav (Today, Calendar, House, Custom/More) with Lucide icons sits above the safe-area inset on every main module. Long-press the custom tab to change it; it never overlaps the assistant composer.

- **Next.js web app** (`apps/web`) with warm, frosted-card UI matching the reference direction (light + dark theme, responsive).
- **Onboarding wizard** (dark obsidian/amber flow): Profile & House Identity (incl. timezone + optional members), Monthly Money Setup (income is logged as a real transaction; rent becomes a recurring bill), Chores Picker, Shopping List Picker, Tab Customizer, Summary/Ready screen with reminders toggle. First run creates a **real, empty household** — demo data is never seeded implicitly; the Maple Street sample is available only via the explicit "Explore sample household" option and stays fully separate. Settings supports multiple households (switch/create/delete) and a demo-only reset that cannot touch real data. “Re-run setup / Edit House” in Settings.
- **Core screens:** Today, Calendar, House, Board (Kanban, local-first), module screens (Money, Bills, Budgets, Savings Plans, Chores, Shopping, Notes, Recipes, Trips, Tickets, Packages, Activity).
- **Real local persistence:** IndexedDB (Dexie) with repository/service layer, sync queue, activity log.
- **Local-first behavior:** works without Google login/cloud. Mutations persist locally and enqueue sync ops.
- **Board UI fallback:** drag-and-drop columns (Inbox/Scheduled/In Progress/Waiting/Bills Due/Done) updating real records.
- **Encrypted backup/export/import:** AES-256-GCM + PBKDF2-SHA256 passphrase-derived key, versioned `.backup` envelope.
- **AI composer:** persistent bottom composer with deterministic local intent parsing (events, chores, shopping, bills, expenses, notes, queries). No usage quota or limit. BYOK/provider hooks documented.
- **API service** (`apps/api`): health; real Google OIDC sign-in (PKCE + RS256 ID-token verification, server-side sessions, logout revocation) when configured; sync push/pull with per-operation acknowledgements, idempotent replay, stale-version conflict acks and a per-household sequence cursor (Postgres via `DATABASE_URL`, in-memory dev store otherwise); household membership enforcement; email invites (SMTP), Web Push sending (VAPID), and a real OpenAI-backed `POST /api/ai/command` structured-action adapter. Security headers, rate limiting, request IDs and structured logs throughout.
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
pnpm ci:verify   # full pipeline (same as CI + pre-push hook): lint + typecheck + all tests + Playwright + builds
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