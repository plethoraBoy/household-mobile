import { db, getMeta, setMeta, DEFAULT_DEVICE_ID_KEY } from "./db";
import { uid, type SyncOp } from "@household/shared";
import { nowIso } from "./utils";

export async function getDeviceId() {
  let id = await getMeta<string>(DEFAULT_DEVICE_ID_KEY);
  if (!id) {
    id = uid("dev");
    await setMeta(DEFAULT_DEVICE_ID_KEY, id);
  }
  return id;
}

export async function enqueueSync(op: Omit<SyncOp, "id" | "deviceId" | "createdAt" | "retryCount" | "status" | "processedAt">) {
  const deviceId = await getDeviceId();
  const record: SyncOp = {
    id: uid("sync"),
    deviceId,
    createdAt: nowIso(),
    retryCount: 0,
    status: "pending",
    processedAt: null,
    nextRetryAt: null,
    ...op,
  };
  await db.syncQueue.put(record);
  return record;
}

export async function getSyncStatus(householdId: string) {
  const rows = await db.syncQueue.where("householdId").equals(householdId).toArray();
  const pending = rows.filter(o => o.status === "pending" || o.status === "failed").length;
  const conflicts = rows.filter(o => o.status === "conflict").length;
  const lastError = rows.filter(o => o.error).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]?.error ?? null;
  return { pending, conflicts, lastError };
}

/** Exponential backoff gate after `attempt` failures (30s doubling, capped at 1h). */
export function nextRetryAfter(attempt: number, now: Date = new Date()): string {
  const seconds = Math.min(30 * Math.pow(2, Math.max(0, attempt)), 3600);
  return new Date(now.getTime() + seconds * 1000).toISOString();
}

function backoffPatch(op: SyncOp, error: string): SyncOp {
  const retryCount = (op.retryCount || 0) + 1;
  return { ...op, status: "failed", retryCount, error, nextRetryAt: nextRetryAfter(retryCount) };
}

type PushAckResult = { id: string; status: "accepted" | "duplicate" | "conflict" | "rejected"; serverSeq?: number; error?: string };

/**
 * Pushes due outbox ops and marks each op synced ONLY when the server
 * acknowledged that exact operation id. Unacknowledged ops stay queued
 * with exponential backoff; server-reported conflicts stay as conflicts.
 */
export async function pushSync(householdId: string) {
  const api = process.env.NEXT_PUBLIC_API_URL;
  const pendingCount = () => db.syncQueue.where("householdId").equals(householdId).filter(o => o.status === "pending" || o.status === "failed").count();
  if (!api) {
    return { ok: false, mode: "local-only" as const, pushed: 0, pulled: 0, conflicts: 0, pending: await pendingCount() };
  }
  const deviceId = await getDeviceId();
  const nowIsoStr = nowIso();
  const due = (await db.syncQueue.where("householdId").equals(householdId).filter(o => o.status === "pending" || o.status === "failed").toArray())
    .filter(o => !o.nextRetryAt || o.nextRetryAt <= nowIsoStr)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  let pushed = 0;
  let lastError: string | null = null;
  if (due.length) {
    try {
      const res = await fetch(`${api}/api/sync/push`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ deviceId, operations: due }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body || !Array.isArray(body.results)) {
        throw new Error((body && typeof body.error === "string" && body.error) || `Sync failed: ${res.status}`);
      }
      const acks = new Map<string, PushAckResult>((body.results as PushAckResult[]).map(r => [r.id, r]));
      const updates: SyncOp[] = [];
      for (const op of due) {
        const ack = acks.get(op.id);
        if (!ack) {
          updates.push(backoffPatch(op, "Server did not acknowledge this operation; it will be retried."));
        } else if (ack.status === "accepted" || ack.status === "duplicate") {
          updates.push({ ...op, status: "synced", processedAt: nowIso(), error: null, nextRetryAt: null, serverSeq: ack.serverSeq ?? op.serverSeq });
          pushed++;
        } else if (ack.status === "conflict") {
          updates.push({ ...op, status: "conflict", error: ack.error || "Server reported a version conflict.", nextRetryAt: null });
        } else {
          updates.push(backoffPatch(op, ack.error || "Server rejected this operation."));
        }
      }
      await db.transaction("rw", db.syncQueue, async () => {
        await db.syncQueue.bulkPut(updates);
      });
    } catch (e: any) {
      lastError = e?.message || "sync error";
      await db.transaction("rw", db.syncQueue, async () => {
        await db.syncQueue.bulkPut(due.map(o => backoffPatch(o, lastError as string)));
      });
    }
  }

  let pulled = 0;
  let conflicts = 0;
  if (!lastError) {
    try {
      const r = await pullSync(householdId, deviceId);
      pulled = r.pulled;
      conflicts = r.conflicts;
    } catch (e: any) {
      lastError = e?.message || "pull failed";
    }
  }
  return { ok: !lastError, mode: "remote" as const, pushed, pulled, conflicts, pending: await pendingCount(), error: lastError };
}

/** Backwards-compatible name used by existing callers. */
export async function simulateSync(householdId: string) {
  return pushSync(householdId);
}

const ENTITY_TABLES: Record<string, string> = {
  household: "households", member: "members", event: "events", chore: "chores", shopping_item: "shopping",
  note: "notes", recipe: "recipes", transaction: "transactions", bill: "bills", budget: "budgets",
  savings_plan: "savings", trip: "trips", ticket: "tickets", package: "packages", inventory: "inventory",
  meal_plan: "mealPlan", maintenance: "maintenance", document: "documents", shared_expense: "sharedExpenses",
  settlement: "settlements", habit: "habits", habit_completion: "habitCompletions", account: "accounts",
  subscription: "subscriptions", utility_account: "utilityAccounts", utility_reading: "utilityReadings",
  contact: "contacts", notification: "notifications", vehicle: "vehicles", pet: "pets", pet_care: "petCare",
};

function cursorKey(householdId: string) {
  return `sync_cursor_seq:${householdId}`;
}

type RemoteOp = {
  id: string; householdId: string; deviceId?: string; entityType: string; entityId: string;
  operation: "create" | "update" | "delete"; payload?: unknown; baseVersion?: number;
  operationVersion?: number; createdAt?: string; serverSeq?: number;
};

async function preserveConflict(op: RemoteOp, loserPayload: unknown, reason: string) {
  const loser = (loserPayload && typeof loserPayload === "object") ? loserPayload as Record<string, unknown> : { id: op.entityId };
  const record: SyncOp = {
    id: uid("sync"),
    householdId: op.householdId,
    deviceId: op.deviceId || "remote",
    entityType: op.entityType,
    entityId: op.entityId,
    operation: op.operation,
    payload: loser,
    baseVersion: typeof loser.version === "number" ? loser.version : (op.baseVersion ?? 0),
    operationVersion: typeof loser.version === "number" ? loser.version : (op.operationVersion ?? 0),
    createdAt: nowIso(),
    retryCount: 0,
    status: "conflict",
    processedAt: null,
    error: reason,
    nextRetryAt: null,
  };
  await db.syncQueue.put(record);
}

/**
 * Pulls remote ops after the stored per-household sequence cursor and applies
 * them locally. Fast-forwards when versions line up; on divergence the later
 * updatedAt wins the row and the losing payload is preserved as a conflict
 * outbox record (visible via getSyncStatus) — nothing is silently dropped.
 * Own-device ops only advance the cursor.
 */
export async function pullSync(householdId: string, knownDeviceId?: string) {
  const api = process.env.NEXT_PUBLIC_API_URL;
  if (!api) return { pulled: 0, conflicts: 0 };
  const deviceId = knownDeviceId || await getDeviceId();
  const cursor = (await getMeta<number>(cursorKey(householdId))) ?? 0;
  const res = await fetch(`${api}/api/sync/pull?householdId=${encodeURIComponent(householdId)}&sinceSeq=${cursor}`, { credentials: "include" });
  if (!res.ok) throw new Error(`Pull failed: ${res.status}`);
  const body = await res.json().catch(() => null);
  const ops: RemoteOp[] = Array.isArray(body?.operations) ? body.operations : [];
  ops.sort((a, b) => (a.serverSeq ?? 0) - (b.serverSeq ?? 0));

  let pulled = 0;
  let conflicts = 0;
  let newCursor = cursor;
  for (const op of ops) {
    if (typeof op.serverSeq === "number") newCursor = Math.max(newCursor, op.serverSeq);
    if (!op.deviceId || op.deviceId === "unknown" || op.deviceId === deviceId) {
      // Ops without a device id from legacy servers are still applied below
      // when they carry a payload; our own device's ops are already local.
      if (op.deviceId === deviceId) continue;
    }
    const tableName = ENTITY_TABLES[op.entityType];
    if (!tableName) continue;
    const table = (db as any)[tableName] as { get: (id: string) => Promise<any>; put: (row: any) => Promise<unknown> };
    if (!table) continue;

    if (op.operation === "delete") {
      const local = await table.get(op.entityId);
      if (!local) { pulled++; continue; }
      const localNewer = typeof local.version === "number" && typeof op.baseVersion === "number" && local.version > op.baseVersion && local.deletedAt == null;
      if (localNewer) {
        await preserveConflict(op, { id: op.entityId, deletedRemotely: true }, "Remote delete conflicts with a newer local edit; local row kept, delete preserved here.");
        conflicts++;
      } else if (!local.deletedAt) {
        const deletedAt = op.createdAt && !Number.isNaN(Date.parse(op.createdAt)) ? op.createdAt : nowIso();
        await table.put({ ...local, deletedAt, updatedAt: nowIso(), version: (local.version ?? 0) + 1 });
      }
      pulled++;
      continue;
    }

    const payload = op.payload as Record<string, unknown> | null;
    if (!payload || typeof payload !== "object" || payload.id !== op.entityId) continue;
    const local = await table.get(op.entityId);
    if (!local) {
      await table.put(payload);
      pulled++;
      continue;
    }
    // Already applied (e.g. cursor crash replay): identical version+timestamp.
    if (local.version === payload.version && local.updatedAt === payload.updatedAt) { pulled++; continue; }
    if (typeof op.baseVersion === "number" && local.version === op.baseVersion) {
      await table.put(payload); // fast-forward: remote built directly on our version
      pulled++;
      continue;
    }
    // Divergent edits: later updatedAt wins, loser preserved as conflict.
    const localTime = Date.parse(String(local.updatedAt ?? ""));
    const remoteTime = Date.parse(String(payload.updatedAt ?? op.createdAt ?? ""));
    if (!Number.isNaN(remoteTime) && (Number.isNaN(localTime) || remoteTime > localTime)) {
      await preserveConflict(op, local, "Conflicting edits: remote version kept, your local version preserved here.");
      await table.put(payload);
    } else {
      await preserveConflict(op, payload, "Conflicting edits: your local version kept, remote version preserved here.");
    }
    conflicts++;
    pulled++;
  }
  if (newCursor !== cursor) await setMeta(cursorKey(householdId), newCursor);
  return { pulled, conflicts };
}
