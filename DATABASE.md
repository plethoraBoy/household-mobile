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

## Dexie schema v2 (additive)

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

## Cloud (planned/production)

PostgreSQL schema should mirror these entities with:
- UUID PKs
- FK constraints to households/members
- household_id tenant isolation on every table
- indexes on (household_id, updated_at), (household_id, due_date), etc.
- sync_operations table with idempotency key (op id)
- audit/activity table append-only

## Migrations

Web uses Dexie versioned schema in `apps/web/src/lib/db.ts`.
Server migrations should be added under `packages/database` (or `apps/api/migrations`) when moving to Postgres.

## Seed data

`apps/web/src/lib/seed.ts` seeds the “Maple Street” demo household on first run (idempotent). Settings includes “Reset demo data” which clears local DB and reseeds.