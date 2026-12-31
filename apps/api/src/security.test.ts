import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import type { Server } from "node:http";

// Deterministic starting point regardless of host env. The auth limiter is
// created at import time, so pin its max before importing the app.
for (const key of ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "AUTH_REQUIRED", "DATABASE_URL", "OPENAI_API_KEY", "SMTP_HOST", "MAIL_FROM", "VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"]) {
  delete process.env[key];
}
process.env.AUTH_RATE_LIMIT_MAX = "3";

const { app } = await import("./index.js");
const { getStore } = await import("./store.js");
const { hashToken } = await import("./auth.js");

async function withServer(fn: (base: string) => Promise<void>) {
  const server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const port = (server.address() as { port: number }).port;
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    server.close();
  }
}

function op(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    householdId: "hh_sec_test",
    entityType: "transaction",
    entityId: "tx_1",
    operation: "create",
    payload: { id: "tx_1", type: "expense", amountMinor: 100, currency: "INR", category: "Food", description: "Lunch", date: "2026-01-01" },
    baseVersion: 0,
    operationVersion: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

test("health reports memory storage + security headers + request id", async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/health`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get("x-request-id") || "", /^[0-9a-f-]{36}$/);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("x-frame-options"), "DENY");
    const body = await res.json() as { storage: string; authRequired: boolean };
    assert.equal(body.storage, "memory");
    assert.equal(body.authRequired, false);
  });
});

test("unknown routes return a generic JSON 404 without internals", async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/does-not-exist`);
    assert.equal(res.status, 404);
    const body = await res.json() as { ok: boolean; error: string };
    assert.equal(body.error, "Not found.");
  });
});

test("sync push per-op acks: accepted with seq, duplicate replay, conflict on stale base, pull cursor", async () => {
  await withServer(async (base) => {
    const push = async (operations: unknown[]) => {
      const res = await fetch(`${base}/api/sync/push`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ deviceId: "dev_test", operations }),
      });
      assert.equal(res.status, 200);
      return res.json() as Promise<{ results: { id: string; status: string; serverSeq?: number }[] }>;
    };

    const first = await push([op("op_1"), op("op_2", { entityId: "tx_2", payload: { id: "tx_2" } })]);
    assert.deepEqual(first.results.map(r => r.status), ["accepted", "accepted"]);
    assert.ok((first.results[0].serverSeq ?? 0) >= 1);
    assert.ok((first.results[1].serverSeq ?? 0) > (first.results[0].serverSeq ?? 0));

    // Replay of the same op id is a duplicate ack, not a second record.
    const replay = await push([op("op_1")]);
    assert.equal(replay.results[0].status, "duplicate");
    assert.equal(replay.results[0].serverSeq, first.results[0].serverSeq);

    // Update built on v1 is accepted; a second stale update built on v1 conflicts.
    const upd = await push([op("op_3", { operation: "update", baseVersion: 1, operationVersion: 2, payload: { id: "tx_1", v: 2 } })]);
    assert.equal(upd.results[0].status, "accepted");
    const stale = await push([op("op_4", { operation: "update", baseVersion: 1, operationVersion: 3, payload: { id: "tx_1", v: 3 } })]);
    assert.equal(stale.results[0].status, "conflict");

    const pullAll = await (await fetch(`${base}/api/sync/pull?householdId=hh_sec_test&sinceSeq=0`)).json() as { operations: unknown[]; cursor: number };
    assert.equal(pullAll.operations.length, 3);
    const pullTail = await (await fetch(`${base}/api/sync/pull?householdId=hh_sec_test&sinceSeq=${first.results[1].serverSeq}`)).json() as { operations: unknown[]; cursor: number };
    assert.equal(pullTail.operations.length, 1);
    assert.ok(pullTail.cursor >= (first.results[1].serverSeq ?? 0));

    const missing = await fetch(`${base}/api/sync/pull`);
    assert.equal(missing.status, 400);
  });
});

test("AI command: 501 without provider key; real adapter call validated when configured", async () => {
  await withServer(async (base) => {
    const noKey = await fetch(`${base}/api/ai/command`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "add a chore" }),
    });
    assert.equal(noKey.status, 501);

    process.env.OPENAI_API_KEY = "test-key";
    const realFetch = globalThis.fetch;
    let acceptNext = true;
    globalThis.fetch = (async (input: unknown, init?: unknown) => {
      const url = String((input as { url?: string })?.url ?? input);
      if (url.includes("api.openai.com")) {
        const content = acceptNext
          ? JSON.stringify({ actions: [{ tool: "create_chore", args: { title: "Dishes" } }] })
          : "not json at all";
        return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200, headers: { "content-type": "application/json" } });
      }
      return realFetch(input as never, init as never);
    }) as typeof fetch;
    try {
      const ok = await fetch(`${base}/api/ai/command`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: "add a chore to wash dishes" }),
      });
      // The stub replaces global fetch including our own client call above via
      // realFetch delegation, so this exercises the real HTTP path + adapter.
      assert.equal(ok.status, 200);
      const body = await ok.json() as { provider: string; actions: { tool: string }[] };
      assert.equal(body.provider, "openai");
      assert.equal(body.actions[0].tool, "create_chore");

      acceptNext = false;
      const bad = await fetch(`${base}/api/ai/command`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: "add a chore" }),
      });
      assert.equal(bad.status, 502);
    } finally {
      globalThis.fetch = realFetch;
      delete process.env.OPENAI_API_KEY;
    }
  });
});

test("auth required blocks sync without session; membership isolates households between users", async () => {
  const store = getStore();
  async function sessionFor(email: string) {
    const user = await store.upsertUserByEmail(email, "Test User", null);
    const token = randomBytes(24).toString("base64url");
    await store.createSession(hashToken(token), user.id, new Date(Date.now() + 3600_000).toISOString());
    return `hos_session=${token}`;
  }
  const cookieA = await sessionFor("owner-a@example.com");
  const cookieB = await sessionFor("stranger-b@example.com");

  process.env.GOOGLE_CLIENT_ID = "test-client-id";
  process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";
  try {
    await withServer(async (base) => {
      // No session + auth required -> 401 before any household logic.
      const unauthenticated = await fetch(`${base}/api/sync/push`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ operations: [op("op_auth_1", { householdId: "hh_auth_test" })] }),
      });
      assert.equal(unauthenticated.status, 401);

      const status = await (await fetch(`${base}/api/auth/status`)).json() as { authRequired: boolean; authenticated: boolean };
      assert.equal(status.authRequired, true);
      assert.equal(status.authenticated, false);

      // First signed-in user bootstraps as owner of the household.
      const pushA = await fetch(`${base}/api/sync/push`, {
        method: "POST",
        headers: { "content-type": "application/json", cookie: cookieA },
        body: JSON.stringify({ operations: [op("op_auth_2", { householdId: "hh_auth_test" })] }),
      });
      assert.equal(pushA.status, 200);
      const bodyA = await pushA.json() as { results: { status: string }[] };
      assert.equal(bodyA.results[0].status, "accepted");

      // A different signed-in user is not a member: per-op rejection + pull 403.
      const pushB = await fetch(`${base}/api/sync/push`, {
        method: "POST",
        headers: { "content-type": "application/json", cookie: cookieB },
        body: JSON.stringify({ operations: [op("op_auth_3", { householdId: "hh_auth_test" })] }),
      });
      const bodyB = await pushB.json() as { results: { status: string; error?: string }[] };
      assert.equal(bodyB.results[0].status, "rejected");
      assert.match(bodyB.results[0].error || "", /not a member/i);

      const pullB = await fetch(`${base}/api/sync/pull?householdId=hh_auth_test&sinceSeq=0`, { headers: { cookie: cookieB } });
      assert.equal(pullB.status, 403);

      const pullA = await fetch(`${base}/api/sync/pull?householdId=hh_auth_test&sinceSeq=0`, { headers: { cookie: cookieA } });
      assert.equal(pullA.status, 200);

      // Logout revokes the session server-side.
      const out = await fetch(`${base}/api/auth/logout`, { method: "POST", headers: { cookie: cookieB } });
      assert.equal(out.status, 200);
      const afterLogout = await (await fetch(`${base}/api/auth/status`, { headers: { cookie: cookieB } })).json() as { authenticated: boolean };
      assert.equal(afterLogout.authenticated, false);
    });
  } finally {
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
  }
});

// NOTE: must run last — it exhausts the shared auth rate-limit bucket (max 3).
test("auth rate limiting returns 429 after the configured burst", async () => {
  await withServer(async (base) => {
    let lastStatus = 0;
    for (let i = 0; i < 5; i++) {
      const res = await fetch(`${base}/api/auth/google/start`, { redirect: "manual" });
      lastStatus = res.status;
      if (lastStatus === 429) break;
    }
    assert.equal(lastStatus, 429);
  });
});
