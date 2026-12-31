# Architecture

## Overview

Household OS is a local-first monorepo application.

- **Frontend (apps/web)**: Next.js App Router, TypeScript, Tailwind. Runs as a static-exportable client app. All data operations go through a local service layer.
- **API (apps/api)**: Express/TypeScript service for cloud auth, sync, AI orchestration, and integrations. Optional for local use.
- **Shared (packages/shared)**: Domain types, Zod schemas, money/date helpers.
- **Desktop/Mobile shell (src-tauri)**: Tauri v2 wraps the web frontend; native plugins for notifications/shell.

## Frontend layers

1. **UI (components/views)**: Today, Calendar, House, Board, Module screens, Onboarding wizard, Modals, Composer.
2. **State**: Zustand for UI state (active view, selected member filter, prefs, modal). Dexie `useLiveQuery` for reactive DB reads.
3. **Services (`lib/services.ts`)**: domain operations (create/update/delete). Every mutation:
   - validates input (Zod where applicable)
   - writes to local DB
   - appends to sync queue
   - writes activity log
4. **Persistence (`lib/db.ts`)**: Dexie/IndexedDB tables for all entities + sync queue + meta.
5. **Sync (`lib/sync.ts`)**: enqueues ops, tracks pending/failed/synced, pushes to API when configured.
6. **Backup (`lib/backup.ts`)**: client-side encrypted export/import.

**Today dashboard:** `TodayView` subscribes to live Dexie queries (events, chores, transactions, bills, budgets, savings, trips, tickets, packages, inventory, maintenance, activity), applies the member filter, and renders KPI cards, charts (Recharts), shopping/pantry watch, coming-up cards and the activity feed. Widget visibility/order persist in user preferences (`dashboardWidgets` / `dashboardOrder`).

**New modules:** `InventoryModule`, `MealsModule`, `MaintenanceModule`, `DocumentsModule`, `SharingModule` and `ReportsModule` live in `components/views/NewModules.tsx` and are opened through the normal module routing (`House → Home management` cards, the custom-tab selector, or the dashboard).

## Data flow

UI -> service -> local DB (source of truth) -> sync queue -> (optional) API push/pull

Reads are reactive from IndexedDB via `useLiveQuery`.

## Local-first guarantees

- App boots without network/auth.
- Seed/demo data created locally.
- All core CRUD works offline.
- Sync queue is durable in IndexedDB.
- Board mode is always available.

## Native

Tauri v2 config points to Next dev/build output. Native plugins: notification, shell. SQLite plugin can be added for native-only persistence (web uses IndexedDB).

## Tradeoffs (current build)

- Web persistence uses IndexedDB (Dexie). Native SQLite adapter is planned via Tauri plugin-sql (interface is compatible).
- API storage is Postgres when `DATABASE_URL` is set (idempotent schema in `apps/api/src/store.ts` + `apps/api/migrations/001_init.sql`); otherwise an in-memory store is used for local development only (data does not survive restarts, and the API logs a warning saying so).
- Auth is real Google OIDC (Authorization Code + PKCE, RS256 ID-token verification against Google JWKS, server-side sessions) when `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` are set; sync then requires a session + household membership. Without Google credentials the API runs in local-dev mode and the web app is fully local-first.
- AI composer uses the deterministic local parser by default; when `NEXT_PUBLIC_API_URL` points at an API with `OPENAI_API_KEY` set, structured actions come from the server provider adapter (`POST /api/ai/command`). Financial actions from either path require an explicit "confirm" reply before saving.
- OCR runs in-browser (Tesseract.js) for receipt photos. Gmail/carrier integrations remain credential-gated adapters with honest not-configured states (see INTEGRATIONS.md).