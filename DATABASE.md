# Database

## Local (web): IndexedDB via Dexie

Database name: `household_os`

Tables:
- `households` (id, name)
- `members` (id, householdId, name, email)
- `events` (id, householdId, start, end, *assigneeIds, updatedAt)
- `chores` (id, householdId, dueDate, status, *assigneeIds, updatedAt)
- `shopping` (id, householdId, bought, category, store, updatedAt)
- `notes` (id, householdId, pinned, category, updatedAt)
- `recipes` (id, householdId, category, updatedAt)
- `transactions` (id, householdId, date, type, category, memberId, billId, updatedAt)
- `bills` (id, householdId, dueDate, status, updatedAt)
- `budgets` (id, householdId, month, category, updatedAt)
- `savings` (id, householdId, updatedAt)
- `trips` (id, householdId, startDate, endDate, updatedAt)
- `tickets` (id, householdId, tripId, dateTime, updatedAt)
- `packages` (id, householdId, status, eta, updatedAt)
- `activity` (id, householdId, createdAt, entityType, entityId)
- `syncQueue` (id, householdId, status, createdAt, entityType, entityId)
- `meta` (key)

## Multi-household (active household context)

- The active household is stored in meta (`active_household_id`) and resolved by `initActiveHousehold()` at app start (stored choice -> legacy `hh_maple` -> oldest household -> none on first run). Service-layer defaults and view queries use `getActiveHouseholdIdSync()` instead of any fixed household id.
- First-time users get **no seeded data**: onboarding creates a new household (unique id) with an owner member. The "Maple Street" sample (`hh_maple`, flagged `isDemo: true`) is created only when the user explicitly chooses "Explore sample household" in onboarding.
- Legacy installs that already have `hh_maple` keep working untouched: it is resolved as the active household.
- Settings lists all households with switch / create / delete. Deleting a household removes only that household's scoped rows (last household cannot be deleted).
- Roles: `owner`, `admin`, `member`, `guest` with a shared permission matrix (`roleCan` in `@household/shared`).

## Dexie schema v2-v4 (additive)

Version 4 adds `transactions.accountId` / `transferGroupId` indexes and `households.isDemo` without touching existing records (unassigned legacy transactions simply affect no account balance). Versions 2-3 added the pantry/meal/maintenance/documents/sharing and habits/accounts/subscriptions/utilities/contacts/notifications/vehicles/pets tables, likewise additively.

Version 2 adds household-scoped tables without touching v1 stores, so existing household data is preserved on upgrade: `inventory`, `mealPlan`, `maintenance`, `documents`, `sharedExpenses`, `settlements`. Backups written before v2 restore into a v2 database (missing tables are treated as empty).

## Entity conventions

All main entities include:
- `id` (globally unique client-generated)
- `householdId`
- `createdAt`, `updatedAt` (ISO)
- `version` (incremented on update)
- `deletedAt` (soft delete, where used)
- `createdBy` / `updatedBy` (where available)

Money is stored as integer minor units (`amountMinor`) with `currency`.

## Cloud (implemented, Postgres when DATABASE_URL is set)

`apps/api/src/store.ts` implements a `Store` interface with two backends: Postgres (production) and in-memory (local development/tests, clearly logged as non-persistent). Tables (see `apps/api/migrations/001_init.sql`):

- `hos_users` (unique email), `hos_sessions` (hashed token, expiry)
- `hos_households`, `hos_memberships` (user + household + role, FK cascades)
- `hos_sync_ops` (op id PK for idempotency, per-household monotonic `server_seq` with UNIQUE(household_id, server_seq), entity index for latest-version checks)
- `hos_push_subscriptions` (endpoint PK)

Tenant isolation is enforced by membership checks on every sync operation (see SYNC.md/SECURITY.md). The DDL is applied idempotently on startup (`IF NOT EXISTS`); treat `migrations/` as the reviewed record of schema changes and bump it with follow-up migrations.

## Migrations

Web uses Dexie versioned schema in `apps/web/src/lib/db.ts` (v1-v4, all additive).
Server schema lives in `apps/api/migrations/001_init.sql`, mirrored by `POSTGRES_DDL` in `apps/api/src/store.ts`.

## Seed data

`apps/web/src/lib/seed.ts` seeds the “Maple Street” demo household **only when explicitly requested** (onboarding → "Explore sample household"); it is idempotent for the demo household id and never runs on first launch. Settings → "Reset demo data" deletes only `hh_maple`-scoped rows in one transaction and reseeds the demo — real households are untouched (`db.delete()` is never used).