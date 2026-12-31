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

## Conflict handling (implemented)

Push (`pushSync` in `apps/web/src/lib/sync.ts`):
- Ops are sent in creation order with the device id. The server replies with a **per-operation acknowledgement** (`accepted` / `duplicate` / `conflict` / `rejected`, with `serverSeq`).
- An op is marked `synced` **only** when its own id was acknowledged as accepted/duplicate. Unacknowledged ops (including partial/no ack lists and network failures) stay `failed` with exponential backoff (`nextRetryAt`: 30s doubling, capped at 1h) and are retried later. Conflicts stay `conflict`.
- Server-side version check: an update/delete whose `baseVersion` is behind the latest server `operationVersion` for that entity is acked `conflict` and not stored.
- Push is idempotent by op id (replays ack as `duplicate` with the original `serverSeq`).

Pull (`pullSync`):
- Cursor-based: the client stores a per-household `serverSeq` cursor in meta and requests ops after it. Own-device ops only advance the cursor.
- Apply rules per op: unknown entity → insert; version built exactly on our local version → fast-forward; identical version+timestamp (crash replay) → no-op; divergent edits → the later `updatedAt` wins the row and the **losing payload is preserved** as a `conflict` outbox record (counted by `getSyncStatus`, never silently dropped). Deletes soft-delete unless a newer local edit exists, in which case the delete is preserved as a conflict.

Known limits: there is no field-level merge and no dedicated conflict-resolution UI yet — conflicted payloads are preserved in the sync queue for inspection/repair, and simultaneous non-overlapping field edits to the same record resolve whole-row by `updatedAt`.

## Local-only honesty

When no API URL is configured the app is fully local: `simulateSync` reports `mode: "local-only"` and leaves operations queued as `pending` instead of pretending they were pushed. The shell label reads “Local only · N queued” or “Local only · all saved on device”. It never claims remote sync success for local persistence.

## Offline behavior

- No network required for normal use.
- Sync status indicator shows Offline / Sync pending / Synced.
- “Sync now” triggers push attempt; failures remain queued.

## Security

When Google auth is configured on the API, every sync request must carry a valid session and the user must be a member of the target household (per-op rejection / pull 403 otherwise; the first signed-in user of a household bootstraps as `owner`). Without Google credentials the API runs in local-dev mode (documented; do not deploy that mode publicly). See SECURITY.md.