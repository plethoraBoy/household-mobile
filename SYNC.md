# Sync

## Model

Local-first, queue-based sync.

1. Mutation happens in local DB first.
2. A sync operation is appended to `syncQueue` (IndexedDB).
3. When online and API configured, client pushes pending ops to `POST /api/sync/push`.
4. Server acknowledges accepted ops (idempotent by op id).
5. Client marks ops as synced.
6. Client can pull remote ops via `GET /api/sync/pull`.

## Sync operation shape

- `id` (idempotency key)
- `householdId`
- `deviceId`
- `entityType`
- `entityId`
- `operation` (create/update/delete)
- `payload`
- `baseVersion` / `operationVersion`
- `createdAt`, `processedAt`
- `retryCount`, `status`, `error`

## Statuses

- `pending`: waiting to sync
- `synced`: acknowledged
- `failed`: last attempt failed (retryable)
- `conflict`: needs resolution (server-detected)
- `dead`: manual intervention required

## Conflict handling

Current implementation:
- local version increments on updates
- sync queue preserves base/operation versions
- server endpoint is a demo idempotent receiver

Production requirements (documented/target):
- server-side version checks per entity
- field-level merge for non-conflicting fields
- last-write-wins only for safe fields
- manual conflict resolution UI for calendar time collisions, note edits, financial record conflicts
- never silently discard unsynced data

## Local-only honesty

When no API URL is configured the app is fully local: `simulateSync` reports `mode: "local-only"` and leaves operations queued as `pending` instead of pretending they were pushed. The shell label reads “Local only · N queued” or “Local only · all saved on device”. It never claims remote sync success for local persistence.

## Offline behavior

- No network required for normal use.
- Sync status indicator shows Offline / Sync pending / Synced.
- “Sync now” triggers push attempt; failures remain queued.

## Security

Every sync request must be authenticated and authorized for the household (server-side). Tenant isolation is mandatory.