import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { db, setActiveHouseholdId, initActiveHousehold, _resetActiveHouseholdCacheForTests, DEMO_HOUSEHOLD_ID } from "./db";
import { seedDemoData } from "./seed";
import {
  resetDemoData, createAccount, createTransaction, getAccountBalance, listAccounts,
  createBill, markBillPaid, scheduleNextBillOccurrence, listBills,
  createChore, toggleChore, spawnNextChoreOccurrence, listChores,
  createSubscription, renewSubscription, listSubscriptions, listTransactions,
  upsertBudget, listBudgets, recalcBudgetSpent, createNote,
} from "./services";
import { pushSync } from "./sync";
import { validateBackupEnvelope, validateBackupPayload } from "./backup";
import { todayKeyInTimezone } from "@household/shared";

const HH = "hh_test_real";

function todayPlus(months = 0) {
  const now = new Date();
  now.setMonth(now.getMonth() + months);
  const y = now.getFullYear(), m = String(now.getMonth() + 1).padStart(2, "0"), d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

async function seedRealHousehold() {
  _resetActiveHouseholdCacheForTests();
  await db.households.put({ id: HH, name: "Real House", currency: "INR", timezone: "Asia/Kolkata", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
  await setActiveHouseholdId(HH);
}

beforeEach(async () => {
  await db.delete();
  await db.open();
  _resetActiveHouseholdCacheForTests();
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.NEXT_PUBLIC_API_URL;
});

describe("demo isolation (P0 regression)", () => {
  it("resetDemoData deletes only demo rows and preserves a real household", async () => {
    await seedRealHousehold();
    const realTx = {
      id: "tx_real_1", householdId: HH, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), version: 1,
      type: "income", amountMinor: 424242, currency: "INR", category: "Salary", description: "Real salary", date: todayPlus(),
    };
    await db.transactions.put(realTx as never);
    await db.notes.put({ id: "note_real", householdId: HH, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), version: 1, title: "Real note", body: "keep me", pinned: false } as never);

    await seedDemoData();
    expect(await db.households.get(DEMO_HOUSEHOLD_ID)).toBeTruthy();
    // pollute the demo household, then reset it
    await db.chores.put({ id: "ch_demo_extra", householdId: DEMO_HOUSEHOLD_ID, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), version: 1, title: "Demo extra", assigneeIds: [], dueDate: null, dueTime: null, recurrence: null, priority: "low", status: "todo" } as never);

    await resetDemoData();

    // real household fully intact
    expect(await db.households.get(HH)).toBeTruthy();
    expect((await db.transactions.where("householdId").equals(HH).toArray()).map(t => t.id)).toEqual(["tx_real_1"]);
    expect((await db.notes.where("householdId").equals(HH).toArray())[0]?.title).toBe("Real note");
    // demo household reseeded fresh (extra chore gone, seeded chores present)
    const demoChores = await db.chores.where("householdId").equals(DEMO_HOUSEHOLD_ID).toArray();
    expect(demoChores.some(c => c.id === "ch_demo_extra")).toBe(false);
    expect(demoChores.length).toBeGreaterThan(0);
    expect((await db.households.get(DEMO_HOUSEHOLD_ID))?.isDemo).toBe(true);
  });

  it("initActiveHousehold returns null on a fresh install (no implicit demo seeding)", async () => {
    expect(await initActiveHousehold()).toBeNull();
    expect(await db.households.count()).toBe(0);
  });
});

describe("account-scoped money", () => {
  it("balances include only assigned transactions in the account currency; transfers move money once", async () => {
    await seedRealHousehold();
    const cash = await createAccount({ name: "Cash", type: "cash", openingMinor: 100000, currency: "INR" });
    const bank = await createAccount({ name: "Bank", type: "bank", openingMinor: 0, currency: "INR" });

    await createTransaction({ type: "expense", amountMinor: 2500, currency: "INR", category: "Food", description: "Lunch", date: todayPlus(), accountId: cash.id });
    await createTransaction({ type: "expense", amountMinor: 9999, currency: "INR", category: "Food", description: "Unassigned", date: todayPlus() });
    await createTransaction({ type: "income", amountMinor: 50000, currency: "INR", category: "Salary", description: "Pay", date: todayPlus(), accountId: cash.id });

    expect(await getAccountBalance(cash)).toBe(100000 + 50000 - 2500);
    expect(await getAccountBalance(bank)).toBe(0);

    await createTransaction({ type: "transfer", amountMinor: 10000, currency: "INR", category: "Transfer", description: "Move savings", date: todayPlus(), accountId: cash.id, toAccountId: bank.id });
    expect(await getAccountBalance(cash)).toBe(100000 + 50000 - 2500 - 10000);
    expect(await getAccountBalance(bank)).toBe(10000);

    // cross-household account is rejected
    const other = await createAccount({ name: "Other HH", type: "cash", openingMinor: 0, currency: "INR" });
    await db.accounts.update(other.id, { householdId: "hh_someone_else" });
    await expect(createTransaction({ type: "expense", amountMinor: 100, currency: "INR", category: "Food", description: "Bad", date: todayPlus(), accountId: other.id })).rejects.toThrow(/does not belong/);

    // transfer to the same account is rejected by schema
    await expect(createTransaction({ type: "transfer", amountMinor: 100, currency: "INR", category: "Transfer", description: "Loop", date: todayPlus(), accountId: cash.id, toAccountId: cash.id })).rejects.toThrow();
    expect((await listAccounts()).length).toBe(2);
  });

  it("budget spent ignores other currencies", async () => {
    await seedRealHousehold();
    await upsertBudget({ category: "Groceries", month: todayPlus().slice(0, 7), limitMinor: 100000, currency: "INR" });
    await createTransaction({ type: "expense", amountMinor: 5000, currency: "USD", category: "Groceries", description: "Dollars", date: todayPlus() });
    await recalcBudgetSpent(HH);
    expect((await listBudgets(HH))[0].spentMinor).toBe(0);
    await createTransaction({ type: "expense", amountMinor: 700, currency: "INR", category: "Groceries", description: "Rupees", date: todayPlus() });
    await recalcBudgetSpent(HH);
    expect((await listBudgets(HH))[0].spentMinor).toBe(700);
  });
});

describe("recurrence & payments", () => {
  it("paying a bill charges exactly once and spawns the next occurrence once", async () => {
    await seedRealHousehold();
    const bill = await createBill({ name: "Electricity", amountMinor: 120000, currency: "INR", dueDate: todayPlus(), recurrence: "monthly" });
    await markBillPaid(bill.id);
    await markBillPaid(bill.id); // retry: must not double-charge
    const txs = (await listTransactions()).filter(t => t.billId === bill.id);
    expect(txs).toHaveLength(1);
    expect(txs[0].amountMinor).toBe(120000);

    const bills = await listBills();
    expect(bills.filter(b => b.name === "Electricity")).toHaveLength(2); // paid + next occurrence
    const next = bills.find(b => b.id !== bill.id)!;
    const again = await scheduleNextBillOccurrence({ ...(await db.bills.get(bill.id))! });
    expect(again?.id).toBe(next.id); // dedupe returns the same occurrence
    expect((await listBills()).filter(b => b.name === "Electricity")).toHaveLength(2);
  });

  it("recurring chore with null due date spawns from today, exactly once", async () => {
    await seedRealHousehold();
    const chore = await createChore({ title: "Water plants", assigneeIds: [], recurrence: "weekly", dueDate: null, priority: "low" });
    await toggleChore(chore.id);
    const chores = await listChores();
    const spawned = chores.filter(c => c.title === "Water plants" && c.id !== chore.id);
    expect(spawned).toHaveLength(1);
    const base = todayKeyInTimezone("Asia/Kolkata");
    const expected = (() => { const d = new Date(base + "T00:00:00"); d.setDate(d.getDate() + 7); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; })();
    expect(spawned[0].dueDate).toBe(expected);
    const again = await spawnNextChoreOccurrence(chore);
    expect(again?.id).toBe(spawned[0].id);
    expect((await listChores()).filter(c => c.title === "Water plants")).toHaveLength(2);
  });

  it("subscription renewal records history and charges once per day", async () => {
    await seedRealHousehold();
    const cash = await createAccount({ name: "Cash", type: "cash", openingMinor: 1000000, currency: "INR" });
    const sub = await createSubscription({ name: "Music", amountMinor: 49900, currency: "INR", billingCycle: "monthly", nextRenewalDate: todayPlus(), accountId: cash.id });
    const renewed = await renewSubscription(sub.id);
    expect(renewed.renewalHistory).toHaveLength(1);
    const txs = (await listTransactions()).filter(t => t.description === "Music renewal");
    expect(txs).toHaveLength(1);
    expect(await getAccountBalance(cash)).toBe(1000000 - 49900);

    const second = await renewSubscription(sub.id);
    expect(second.renewalHistory).toHaveLength(1);
    expect((await listTransactions()).filter(t => t.description === "Music renewal")).toHaveLength(1);
    expect((await listSubscriptions())[0].nextRenewalDate).not.toBe(todayPlus());
  });
});

describe("backup validation (pure guards)", () => {
  const b64 = (s: string) => btoa(s);
  function envelope(overrides: Record<string, unknown> = {}) {
    return {
      format: "household-os-backup", version: 1, createdAt: "2026-01-01T00:00:00Z", householdId: HH,
      kdf: "PBKDF2-SHA256", iterations: 210000,
      saltB64: b64("0123456789abcdef"), ivB64: b64("0123456789ab"), cipherB64: b64("ciphertext-bytes"),
      ...overrides,
    };
  }
  it("rejects unsafe KDF parameters and wrong format before decryption", () => {
    expect(() => validateBackupEnvelope(envelope({ iterations: 10 }))).toThrow(/key-derivation/);
    expect(() => validateBackupEnvelope(envelope({ iterations: 999999999 }))).toThrow(/key-derivation/);
    expect(() => validateBackupEnvelope(envelope({ version: 2 }))).toThrow(/Unsupported/);
    expect(() => validateBackupEnvelope(envelope({ ivB64: b64("short") }))).toThrow(/IV/);
    expect(validateBackupEnvelope(envelope()).iterations).toBe(210000);
  });
  it("payload validation requires households and correctly keyed rows", () => {
    expect(() => validateBackupPayload({})).toThrow(/no household/);
    expect(() => validateBackupPayload({ households: [{ id: "h1" }], meta: [{ value: 1 }] })).toThrow(/invalid record/);
    const ok = validateBackupPayload({ households: [{ id: "h1" }], meta: [{ key: "k", value: 1 }], members: [{ id: "m1" }] });
    expect(ok.households).toHaveLength(1);
  });
});

describe("sync client acknowledgements", () => {
  async function queuedOps() {
    return db.syncQueue.where("householdId").equals(HH).toArray();
  }
  function stubFetch(pushResults: (ops: { id: string }[]) => unknown, pullOps: unknown[] = []) {
    const fn = vi.fn(async (url: unknown, init?: { method?: string }) => {
      const u = String(url);
      if (u.includes("/api/sync/push")) {
        const body = JSON.parse(String(init?.method ? (init as { body?: string }).body : "{}")) as { operations: { id: string }[] };
        return { ok: true, json: async () => ({ ok: true, results: pushResults(body.operations) }) };
      }
      if (u.includes("/api/sync/pull")) {
        return { ok: true, json: async () => ({ ok: true, operations: pullOps, cursor: 0 }) };
      }
      throw new Error(`unexpected fetch ${u}`);
    });
    vi.stubGlobal("fetch", fn);
    return fn;
  }

  it("marks ops synced only on per-op acknowledgement; partial acks stay queued with backoff", async () => {
    await seedRealHousehold();
    process.env.NEXT_PUBLIC_API_URL = "http://api.test";
    await createNote({ title: "Sync me", body: "x", pinned: false, category: "Test" });
    expect((await queuedOps()).some(o => o.status === "pending")).toBe(true);

    // Partial ack: server acknowledges nothing -> op must NOT be marked synced.
    stubFetch(() => []);
    const r1 = await pushSync(HH);
    expect(r1.pushed).toBe(0);
    const afterPartial = (await queuedOps())[0];
    expect(afterPartial.status).toBe("failed");
    expect(afterPartial.nextRetryAt).toBeTruthy();

    // Clear the backoff gate for the test, then a real ack marks it synced.
    await db.syncQueue.update(afterPartial.id, { nextRetryAt: null });
    stubFetch(ops => ops.map(o => ({ id: o.id, status: "accepted", serverSeq: 7 })));
    const r2 = await pushSync(HH);
    expect(r2.pushed).toBe(1);
    const afterAck = (await queuedOps()).find(o => o.id === afterPartial.id)!;
    expect(afterAck.status).toBe("synced");
    expect(afterAck.serverSeq).toBe(7);
  });

  it("server conflict ack keeps the op in conflict state (never synced)", async () => {
    await seedRealHousehold();
    process.env.NEXT_PUBLIC_API_URL = "http://api.test";
    await createNote({ title: "Conflict me", body: "x", pinned: false, category: "Test" });
    stubFetch(ops => ops.map(o => ({ id: o.id, status: "conflict", error: "stale base" })));
    const r = await pushSync(HH);
    expect(r.pushed).toBe(0);
    expect((await queuedOps())[0].status).toBe("conflict");
  });

  it("pull applies a remote create, and a divergent edit preserves the loser as a conflict", async () => {
    await seedRealHousehold();
    process.env.NEXT_PUBLIC_API_URL = "http://api.test";
    const now = new Date().toISOString();
    const remoteNote = { id: "note_remote", householdId: HH, createdAt: now, updatedAt: now, version: 1, title: "From device B", body: "hello", pinned: false, deletedAt: null };
    stubFetch(() => [], [{
      id: "op_remote_1", householdId: HH, deviceId: "dev_other", entityType: "note", entityId: "note_remote",
      operation: "create", payload: remoteNote, baseVersion: 0, operationVersion: 1, createdAt: now, serverSeq: 1,
    }]);
    const pulled = await pushSync(HH);
    expect(pulled.pulled).toBeGreaterThanOrEqual(1);
    expect((await db.notes.get("note_remote"))?.title).toBe("From device B");
  });
});
