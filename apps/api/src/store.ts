import { randomUUID } from "node:crypto";
import pg from "pg";

export type UserRecord = { id: string; email: string; name: string | null; picture: string | null };
export type SessionRecord = { userId: string; expiresAt: string };
export type SyncOpRecord = {
  id: string;
  householdId: string;
  deviceId: string | null;
  entityType: string;
  entityId: string;
  operation: "create" | "update" | "delete";
  payload: unknown;
  baseVersion: number | null;
  operationVersion: number | null;
  createdAt: string | null;
  serverSeq: number;
};
export type PushSubRecord = { endpoint: string; keys: { p256dh: string; auth: string }; userId: string | null };

export interface Store {
  readonly kind: "postgres" | "memory";
  ready(): Promise<void>;
  upsertUserByEmail(email: string, name: string | null, picture: string | null): Promise<UserRecord>;
  getUser(id: string): Promise<UserRecord | null>;
  createSession(tokenHash: string, userId: string, expiresAt: string): Promise<void>;
  getSession(tokenHash: string): Promise<SessionRecord | null>;
  deleteSession(tokenHash: string): Promise<void>;
  countMemberships(householdId: string): Promise<number>;
  getMembership(userId: string, householdId: string): Promise<string | null>;
  addMembership(userId: string, householdId: string, role: string): Promise<void>;
  hasSyncOp(id: string): Promise<{ serverSeq: number } | null>;
  latestEntityVersion(householdId: string, entityType: string, entityId: string): Promise<number | null>;
  insertSyncOps(ops: Omit<SyncOpRecord, "serverSeq">[]): Promise<SyncOpRecord[]>;
  pullSyncOps(householdId: string, sinceSeq: number, limit: number): Promise<SyncOpRecord[]>;
  putPushSubscription(sub: PushSubRecord): Promise<void>;
  deletePushSubscription(endpoint: string): Promise<boolean>;
  listPushSubscriptions(): Promise<PushSubRecord[]>;
}

/* ------------------------------- Memory store (dev/test) ------------------------------- */

export class MemoryStore implements Store {
  readonly kind = "memory" as const;
  private users = new Map<string, UserRecord>();
  private usersByEmail = new Map<string, string>();
  private sessions = new Map<string, SessionRecord>();
  private households = new Set<string>();
  private memberships = new Map<string, string>(); // `${userId}|${householdId}` -> role
  private ops = new Map<string, SyncOpRecord>();
  private seqByHousehold = new Map<string, number>();
  private pushSubs = new Map<string, PushSubRecord>();

  async ready() { /* nothing to initialise */ }

  async upsertUserByEmail(email: string, name: string | null, picture: string | null): Promise<UserRecord> {
    const key = email.toLowerCase();
    const existingId = this.usersByEmail.get(key);
    if (existingId) {
      const user = { ...this.users.get(existingId)!, name: name ?? this.users.get(existingId)!.name, picture: picture ?? this.users.get(existingId)!.picture };
      this.users.set(existingId, user);
      return user;
    }
    const user: UserRecord = { id: `usr_${randomUUID()}`, email: key, name, picture };
    this.users.set(user.id, user);
    this.usersByEmail.set(key, user.id);
    return user;
  }
  async getUser(id: string) { return this.users.get(id) ?? null; }
  async createSession(tokenHash: string, userId: string, expiresAt: string) { this.sessions.set(tokenHash, { userId, expiresAt }); }
  async getSession(tokenHash: string) {
    const s = this.sessions.get(tokenHash);
    if (!s) return null;
    if (Date.parse(s.expiresAt) <= Date.now()) { this.sessions.delete(tokenHash); return null; }
    return s;
  }
  async deleteSession(tokenHash: string) { this.sessions.delete(tokenHash); }
  async countMemberships(householdId: string) {
    let n = 0;
    for (const key of this.memberships.keys()) if (key.endsWith(`|${householdId}`)) n++;
    return n;
  }
  async getMembership(userId: string, householdId: string) { return this.memberships.get(`${userId}|${householdId}`) ?? null; }
  async addMembership(userId: string, householdId: string, role: string) {
    this.households.add(householdId);
    this.memberships.set(`${userId}|${householdId}`, role);
  }
  async hasSyncOp(id: string) { const op = this.ops.get(id); return op ? { serverSeq: op.serverSeq } : null; }
  async latestEntityVersion(householdId: string, entityType: string, entityId: string) {
    let latest: SyncOpRecord | null = null;
    for (const op of this.ops.values()) {
      if (op.householdId === householdId && op.entityType === entityType && op.entityId === entityId) {
        if (!latest || op.serverSeq > latest.serverSeq) latest = op;
      }
    }
    return latest?.operationVersion ?? null;
  }
  async insertSyncOps(ops: Omit<SyncOpRecord, "serverSeq">[]): Promise<SyncOpRecord[]> {
    const inserted: SyncOpRecord[] = [];
    for (const op of ops) {
      if (this.ops.has(op.id)) continue;
      this.households.add(op.householdId);
      const seq = (this.seqByHousehold.get(op.householdId) ?? 0) + 1;
      this.seqByHousehold.set(op.householdId, seq);
      const record = { ...op, serverSeq: seq };
      this.ops.set(op.id, record);
      inserted.push(record);
    }
    return inserted;
  }
  async pullSyncOps(householdId: string, sinceSeq: number, limit: number) {
    return [...this.ops.values()]
      .filter(o => o.householdId === householdId && o.serverSeq > sinceSeq)
      .sort((a, b) => a.serverSeq - b.serverSeq)
      .slice(0, limit);
  }
  async putPushSubscription(sub: PushSubRecord) { this.pushSubs.set(sub.endpoint, sub); }
  async deletePushSubscription(endpoint: string) { return this.pushSubs.delete(endpoint); }
  async listPushSubscriptions() { return [...this.pushSubs.values()]; }
}

/* ------------------------------- PostgreSQL store ------------------------------- */

export const POSTGRES_DDL = `
CREATE TABLE IF NOT EXISTS hos_users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT,
  picture TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS hos_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES hos_users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS hos_households (
  id TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS hos_memberships (
  user_id TEXT NOT NULL REFERENCES hos_users(id) ON DELETE CASCADE,
  household_id TEXT NOT NULL REFERENCES hos_households(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, household_id)
);
CREATE TABLE IF NOT EXISTS hos_sync_ops (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL,
  device_id TEXT,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  operation TEXT NOT NULL,
  payload JSONB,
  base_version INT,
  operation_version INT,
  client_created_at TEXT,
  server_seq BIGINT NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (household_id, server_seq)
);
CREATE INDEX IF NOT EXISTS hos_sync_ops_household_seq_idx ON hos_sync_ops (household_id, server_seq);
CREATE INDEX IF NOT EXISTS hos_sync_ops_entity_idx ON hos_sync_ops (household_id, entity_type, entity_id);
CREATE TABLE IF NOT EXISTS hos_push_subscriptions (
  endpoint TEXT PRIMARY KEY,
  keys JSONB NOT NULL,
  user_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
`;

function userFromRow(r: { id: string; email: string; name: string | null; picture: string | null }): UserRecord {
  return { id: r.id, email: r.email, name: r.name, picture: r.picture };
}
function opFromRow(r: Record<string, unknown>): SyncOpRecord {
  return {
    id: String(r.id),
    householdId: String(r.household_id),
    deviceId: (r.device_id as string | null) ?? null,
    entityType: String(r.entity_type),
    entityId: String(r.entity_id),
    operation: r.operation as SyncOpRecord["operation"],
    payload: r.payload ?? null,
    baseVersion: (r.base_version as number | null) ?? null,
    operationVersion: (r.operation_version as number | null) ?? null,
    createdAt: (r.client_created_at as string | null) ?? null,
    serverSeq: Number(r.server_seq),
  };
}

export class PgStore implements Store {
  readonly kind = "postgres" as const;
  private pool: pg.Pool;
  private readyPromise: Promise<void> | null = null;

  constructor(connectionString: string) {
    this.pool = new pg.Pool({ connectionString, max: 10 });
  }

  ready(): Promise<void> {
    if (!this.readyPromise) {
      this.readyPromise = this.pool.query(POSTGRES_DDL).then(() => undefined);
    }
    return this.readyPromise;
  }

  async upsertUserByEmail(email: string, name: string | null, picture: string | null): Promise<UserRecord> {
    await this.ready();
    const key = email.toLowerCase();
    const res = await this.pool.query(
      `INSERT INTO hos_users (id, email, name, picture) VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO UPDATE SET name = COALESCE(EXCLUDED.name, hos_users.name), picture = COALESCE(EXCLUDED.picture, hos_users.picture)
       RETURNING id, email, name, picture`,
      [`usr_${randomUUID()}`, key, name, picture],
    );
    return userFromRow(res.rows[0]);
  }
  async getUser(id: string) {
    await this.ready();
    const res = await this.pool.query(`SELECT id, email, name, picture FROM hos_users WHERE id = $1`, [id]);
    return res.rows[0] ? userFromRow(res.rows[0]) : null;
  }
  async createSession(tokenHash: string, userId: string, expiresAt: string) {
    await this.ready();
    await this.pool.query(`INSERT INTO hos_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)`, [tokenHash, userId, expiresAt]);
  }
  async getSession(tokenHash: string) {
    await this.ready();
    const res = await this.pool.query(`SELECT user_id, expires_at FROM hos_sessions WHERE token_hash = $1`, [tokenHash]);
    const row = res.rows[0];
    if (!row) return null;
    const expiresAt = new Date(row.expires_at as string).toISOString();
    if (Date.parse(expiresAt) <= Date.now()) {
      await this.pool.query(`DELETE FROM hos_sessions WHERE token_hash = $1`, [tokenHash]);
      return null;
    }
    return { userId: String(row.user_id), expiresAt };
  }
  async deleteSession(tokenHash: string) {
    await this.ready();
    await this.pool.query(`DELETE FROM hos_sessions WHERE token_hash = $1`, [tokenHash]);
  }
  async countMemberships(householdId: string) {
    await this.ready();
    const res = await this.pool.query(`SELECT COUNT(*)::int AS n FROM hos_memberships WHERE household_id = $1`, [householdId]);
    return Number(res.rows[0].n);
  }
  async getMembership(userId: string, householdId: string) {
    await this.ready();
    const res = await this.pool.query(`SELECT role FROM hos_memberships WHERE user_id = $1 AND household_id = $2`, [userId, householdId]);
    return res.rows[0] ? String(res.rows[0].role) : null;
  }
  async addMembership(userId: string, householdId: string, role: string) {
    await this.ready();
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(`INSERT INTO hos_households (id) VALUES ($1) ON CONFLICT (id) DO NOTHING`, [householdId]);
      await client.query(
        `INSERT INTO hos_memberships (user_id, household_id, role) VALUES ($1, $2, $3)
         ON CONFLICT (user_id, household_id) DO NOTHING`,
        [userId, householdId, role],
      );
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }
  async hasSyncOp(id: string) {
    await this.ready();
    const res = await this.pool.query(`SELECT server_seq FROM hos_sync_ops WHERE id = $1`, [id]);
    return res.rows[0] ? { serverSeq: Number(res.rows[0].server_seq) } : null;
  }
  async latestEntityVersion(householdId: string, entityType: string, entityId: string) {
    await this.ready();
    const res = await this.pool.query(
      `SELECT operation_version FROM hos_sync_ops WHERE household_id = $1 AND entity_type = $2 AND entity_id = $3 ORDER BY server_seq DESC LIMIT 1`,
      [householdId, entityType, entityId],
    );
    const v = res.rows[0]?.operation_version;
    return (typeof v === "number") ? v : null;
  }
  async insertSyncOps(ops: Omit<SyncOpRecord, "serverSeq">[]): Promise<SyncOpRecord[]> {
    await this.ready();
    const inserted: SyncOpRecord[] = [];
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const seqByHousehold = new Map<string, number>();
      for (const op of ops) {
        await client.query(`INSERT INTO hos_households (id) VALUES ($1) ON CONFLICT (id) DO NOTHING`, [op.householdId]);
        // Serialize sequence allocation per household with a row lock.
        await client.query(`SELECT id FROM hos_households WHERE id = $1 FOR UPDATE`, [op.householdId]);
        if (!seqByHousehold.has(op.householdId)) {
          const res = await client.query(`SELECT COALESCE(MAX(server_seq), 0)::bigint AS max_seq FROM hos_sync_ops WHERE household_id = $1`, [op.householdId]);
          seqByHousehold.set(op.householdId, Number(res.rows[0].max_seq));
        }
        const dup = await client.query(`SELECT server_seq FROM hos_sync_ops WHERE id = $1`, [op.id]);
        if (dup.rows[0]) continue;
        const seq = (seqByHousehold.get(op.householdId) ?? 0) + 1;
        seqByHousehold.set(op.householdId, seq);
        await client.query(
          `INSERT INTO hos_sync_ops (id, household_id, device_id, entity_type, entity_id, operation, payload, base_version, operation_version, client_created_at, server_seq)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          [op.id, op.householdId, op.deviceId, op.entityType, op.entityId, op.operation, op.payload === null ? null : JSON.stringify(op.payload), op.baseVersion, op.operationVersion, op.createdAt, seq],
        );
        inserted.push({ ...op, serverSeq: seq });
      }
      await client.query("COMMIT");
      return inserted;
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }
  async pullSyncOps(householdId: string, sinceSeq: number, limit: number) {
    await this.ready();
    const res = await this.pool.query(
      `SELECT id, household_id, device_id, entity_type, entity_id, operation, payload, base_version, operation_version, client_created_at, server_seq
       FROM hos_sync_ops WHERE household_id = $1 AND server_seq > $2 ORDER BY server_seq ASC LIMIT $3`,
      [householdId, sinceSeq, limit],
    );
    return res.rows.map(opFromRow);
  }
  async putPushSubscription(sub: PushSubRecord) {
    await this.ready();
    await this.pool.query(
      `INSERT INTO hos_push_subscriptions (endpoint, keys, user_id) VALUES ($1, $2, $3)
       ON CONFLICT (endpoint) DO UPDATE SET keys = EXCLUDED.keys, user_id = EXCLUDED.user_id`,
      [sub.endpoint, JSON.stringify(sub.keys), sub.userId],
    );
  }
  async deletePushSubscription(endpoint: string) {
    await this.ready();
    const res = await this.pool.query(`DELETE FROM hos_push_subscriptions WHERE endpoint = $1`, [endpoint]);
    return (res.rowCount ?? 0) > 0;
  }
  async listPushSubscriptions() {
    await this.ready();
    const res = await this.pool.query(`SELECT endpoint, keys, user_id FROM hos_push_subscriptions`);
    return res.rows.map((r: { endpoint: string; keys: PushSubRecord["keys"]; user_id: string | null }) => ({ endpoint: r.endpoint, keys: r.keys, userId: r.user_id }));
  }
}

let singleton: Store | null = null;
export function getStore(): Store {
  if (singleton) return singleton;
  const url = process.env.DATABASE_URL;
  if (url) {
    singleton = new PgStore(url);
  } else {
    console.log(JSON.stringify({ level: "warn", msg: "DATABASE_URL not set; using in-memory store (development only — data does not survive restarts)" }));
    singleton = new MemoryStore();
  }
  return singleton;
}
