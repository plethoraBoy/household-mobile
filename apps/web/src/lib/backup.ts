import { db, getActiveHouseholdIdSync, initActiveHousehold } from "./db";
import { nowIso } from "./utils";

type BackupEnvelope = {
  format: "household-os-backup";
  version: 1;
  createdAt: string;
  householdId: string;
  kdf: "PBKDF2-SHA256";
  iterations: number;
  saltB64: string;
  ivB64: string;
  cipherB64: string;
};

export const MAX_BACKUP_BYTES = 64 * 1024 * 1024;
const MIN_ITERATIONS = 10_000;
const MAX_ITERATIONS = 2_000_000;

const BACKUP_TABLE_KEYS = [
  "households", "members", "events", "chores", "shopping", "notes", "recipes", "transactions",
  "bills", "budgets", "savings", "trips", "tickets", "packages", "inventory", "mealPlan",
  "maintenance", "documents", "sharedExpenses", "settlements", "habits", "habitCompletions",
  "accounts", "subscriptions", "utilityAccounts", "utilityReadings", "contacts", "notifications",
  "vehicles", "pets", "petCare", "activity", "meta",
] as const;
type BackupTableKey = (typeof BACKUP_TABLE_KEYS)[number];
type BackupPayload = { exportedAt?: string; householdId?: string } & Partial<Record<BackupTableKey, unknown[]>>;

function b64(bytes: ArrayBuffer | Uint8Array) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = ""; for (let i=0;i<arr.length;i++) s += String.fromCharCode(arr[i]); return btoa(s);
}
function unb64(s: string) {
  const bin = atob(s); const out = new Uint8Array(bin.length); for (let i=0;i<bin.length;i++) out[i]=bin.charCodeAt(i); return out;
}

async function deriveKey(passphrase: string, salt: Uint8Array, iterations: number) {
  const enc = new TextEncoder();
  const base = await crypto.subtle.importKey("raw", enc.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: salt as BufferSource, iterations, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

/** Strict envelope validation. Runs before any key derivation or decryption. */
export function validateBackupEnvelope(raw: unknown): BackupEnvelope {
  if (!raw || typeof raw !== "object") throw new Error("This file is not a Household OS backup.");
  const e = raw as Record<string, unknown>;
  if (e.format !== "household-os-backup" || e.version !== 1) throw new Error("Unsupported backup format.");
  if (e.kdf !== "PBKDF2-SHA256") throw new Error("Unsupported backup encryption.");
  const iterations = e.iterations;
  if (typeof iterations !== "number" || !Number.isInteger(iterations) || iterations < MIN_ITERATIONS || iterations > MAX_ITERATIONS) {
    throw new Error("Backup key-derivation parameters are invalid or unsafe.");
  }
  for (const field of ["saltB64", "ivB64", "cipherB64"] as const) {
    if (typeof e[field] !== "string" || (e[field] as string).length === 0) throw new Error(`Backup is missing ${field}.`);
  }
  let salt: Uint8Array, iv: Uint8Array, cipher: Uint8Array;
  try {
    salt = unb64(e.saltB64 as string); iv = unb64(e.ivB64 as string); cipher = unb64(e.cipherB64 as string);
  } catch {
    throw new Error("Backup encoding is corrupted.");
  }
  if (salt.length < 8 || salt.length > 64) throw new Error("Backup salt is invalid.");
  if (iv.length !== 12) throw new Error("Backup IV is invalid.");
  if (cipher.length === 0 || cipher.length > MAX_BACKUP_BYTES) throw new Error("Backup payload size is invalid.");
  return {
    format: "household-os-backup", version: 1,
    createdAt: typeof e.createdAt === "string" ? e.createdAt : "",
    householdId: typeof e.householdId === "string" ? e.householdId : "",
    kdf: "PBKDF2-SHA256", iterations,
    saltB64: e.saltB64 as string, ivB64: e.ivB64 as string, cipherB64: e.cipherB64 as string,
  };
}

/** Validates decrypted payload shape before anything is restored. */
export function validateBackupPayload(raw: unknown): BackupPayload {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Backup contents are corrupted.");
  const p = raw as Record<string, unknown>;
  const out: BackupPayload = {};
  if (typeof p.exportedAt === "string") out.exportedAt = p.exportedAt;
  if (typeof p.householdId === "string") out.householdId = p.householdId;
  for (const key of BACKUP_TABLE_KEYS) {
    const value = p[key];
    if (value === undefined) continue;
    if (!Array.isArray(value)) throw new Error(`Backup section "${key}" is corrupted.`);
    for (const row of value) {
      if (!row || typeof row !== "object") throw new Error(`Backup section "${key}" contains an invalid record.`);
      // meta rows are keyed by `key`; every other table by `id`.
      const keyField = key === "meta" ? (row as { key?: unknown }).key : (row as { id?: unknown }).id;
      if (typeof keyField !== "string") throw new Error(`Backup section "${key}" contains an invalid record.`);
    }
    out[key] = value;
  }
  if (!out.households?.length) throw new Error("Backup contains no household to restore.");
  return out;
}

async function decryptBackup(envelope: BackupEnvelope, passphrase: string): Promise<BackupPayload> {
  const salt = unb64(envelope.saltB64);
  const iv = unb64(envelope.ivB64);
  const cipher = unb64(envelope.cipherB64);
  const key = await deriveKey(passphrase, salt, envelope.iterations);
  let plaintext: ArrayBuffer;
  try {
    plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv: iv as BufferSource }, key, cipher as BufferSource);
  } catch {
    throw new Error("Wrong passphrase or corrupted backup.");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(plaintext));
  } catch {
    throw new Error("Backup contents are corrupted.");
  }
  return validateBackupPayload(parsed);
}

export async function exportBackup(passphrase: string, householdId: string = getActiveHouseholdIdSync()) {
  const payload: BackupPayload = { exportedAt: nowIso(), householdId } as BackupPayload;
  for (const key of BACKUP_TABLE_KEYS) {
    payload[key] = await (db as any)[key].toArray();
  }
  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const iterations = 210000;
  const key = await deriveKey(passphrase, salt, iterations);
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv as BufferSource }, key, plaintext as BufferSource);
  const envelope: BackupEnvelope = {
    format: "household-os-backup",
    version: 1,
    createdAt: nowIso(),
    householdId,
    kdf: "PBKDF2-SHA256",
    iterations,
    saltB64: b64(salt),
    ivB64: b64(iv),
    cipherB64: b64(cipher),
  };
  const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `householdos-backup-${new Date().toISOString().slice(0,10)}.backup`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Decrypts and validates a backup WITHOUT changing local data. */
export async function previewBackup(file: File, passphrase: string) {
  if (file.size > MAX_BACKUP_BYTES) throw new Error("Backup file is too large.");
  const envelope = validateBackupEnvelope(JSON.parse(await file.text()));
  const payload = await decryptBackup(envelope, passphrase);
  const counts: Partial<Record<BackupTableKey, number>> = {};
  let total = 0;
  for (const key of BACKUP_TABLE_KEYS) {
    const n = payload[key]?.length ?? 0;
    if (n) counts[key] = n;
    total += n;
  }
  return {
    createdAt: envelope.createdAt || payload.exportedAt || null,
    householdId: envelope.householdId || payload.householdId || null,
    households: (payload.households ?? []) as unknown as { id: string; name?: string }[],
    counts,
    total,
  };
}

export async function importBackup(file: File, passphrase: string) {
  if (file.size > MAX_BACKUP_BYTES) throw new Error("Backup file is too large.");
  const envelope = validateBackupEnvelope(JSON.parse(await file.text()));
  // Fully decrypt + validate BEFORE deleting anything. The restore below runs
  // in a single transaction, so a failure mid-restore rolls back instead of
  // leaving an empty database.
  const payload = await decryptBackup(envelope, passphrase);
  const tables = BACKUP_TABLE_KEYS.map(k => (db as any)[k]);
  await db.transaction("rw", [...tables, db.syncQueue], async () => {
    for (const t of tables) await t.clear();
    await db.syncQueue.clear();
    for (const key of BACKUP_TABLE_KEYS) {
      const rows = payload[key];
      if (rows?.length) await (db as any)[key].bulkPut(rows);
    }
  });
  // Re-resolve the active household from the restored data.
  await initActiveHousehold();
}
