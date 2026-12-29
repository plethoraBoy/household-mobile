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
    ...op,
  };
  await db.syncQueue.put(record);
  return record;
}

export async function getSyncStatus(householdId: string) {
  const pending = await db.syncQueue.where("householdId").equals(householdId).filter(o => o.status === "pending" || o.status === "failed").count();
  const conflicts = await db.syncQueue.where("householdId").equals(householdId).filter(o => o.status === "conflict").count();
  return { pending, conflicts };
}

export async function markAllSynced(householdId: string) {
  const rows = await db.syncQueue.where("householdId").equals(householdId).toArray();
  const now = nowIso();
  await Promise.all(rows.filter(r => r.status === "pending").map(r => db.syncQueue.put({ ...r, status: "synced", processedAt: now })));
}

export async function simulateSync(householdId: string) {
  // Local-first: "sync" marks pending ops as synced when API is not configured.
  // Real API sync would POST pending ops to /api/sync and apply server ack.
  const api = process.env.NEXT_PUBLIC_API_URL;
  if (!api) {
    // No remote configured: work stays safely queued as "pending" (local-only).
    // Never claim a remote sync happened when nothing left this device.
    return { ok: false, mode: "local-only" as const, pushed: 0, pending: await db.syncQueue.where("householdId").equals(householdId).filter(o => o.status === "pending").count() };
  }
  try {
    const pending = await db.syncQueue.where("householdId").equals(householdId).filter(o => o.status === "pending" || o.status === "failed").toArray();
    if (pending.length === 0) return { ok: true, mode: "remote" as const, pushed: 0 };
    const res = await fetch(`${api}/api/sync/push`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ operations: pending }),
    });
    if (!res.ok) throw new Error(`Sync failed: ${res.status}`);
    const now = nowIso();
    await Promise.all(pending.map(r => db.syncQueue.put({ ...r, status: "synced", processedAt: now, error: null })));
    return { ok: true, mode: "remote" as const, pushed: pending.length };
  } catch (e: any) {
    const pending = await db.syncQueue.where("householdId").equals(householdId).filter(o => o.status === "pending").toArray();
    await Promise.all(pending.map(r => db.syncQueue.put({ ...r, status: "failed", retryCount: r.retryCount + 1, error: e?.message || "sync error" })));
    return { ok: false, mode: "remote" as const, error: e?.message || "sync error" };
  }
}
