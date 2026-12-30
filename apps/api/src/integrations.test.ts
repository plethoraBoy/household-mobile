import test from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";

// Ensure the "not configured" paths are exercised regardless of the host env.
for (const key of ["SMTP_HOST", "MAIL_FROM", "VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "PUSH_API_TOKEN"]) {
  delete process.env[key];
}

const { app } = await import("./index.js");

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

const SUB = {
  endpoint: "https://push.example.com/sub/abc123",
  keys: { p256dh: "test-p256dh-key", auth: "test-auth-key" },
};

test("invite email: invalid recipient is rejected, unconfigured SMTP returns 501", async () => {
  await withServer(async (base) => {
    const bad = await fetch(`${base}/api/email/invite`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ to: "not-an-email" }),
    });
    assert.equal(bad.status, 400);

    const unconfigured = await fetch(`${base}/api/email/invite`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ to: "person@example.com", householdName: "Maple Street" }),
    });
    assert.equal(unconfigured.status, 501);
    const body = (await unconfigured.json()) as { ok: boolean; error: string };
    assert.equal(body.ok, false);
    assert.match(body.error, /SMTP_HOST/);
  });
});

test("invite email: configured but unreachable SMTP returns 502", async () => {
  process.env.SMTP_HOST = "127.0.0.1";
  process.env.SMTP_PORT = "1";
  process.env.MAIL_FROM = "Household OS <invites@example.com>";
  try {
    await withServer(async (base) => {
      const res = await fetch(`${base}/api/email/invite`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ to: "person@example.com" }),
      });
      assert.equal(res.status, 502);
    });
  } finally {
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_PORT;
    delete process.env.MAIL_FROM;
  }
});

test("push: subscribe validates, stores, status reflects count, unsubscribe removes", async () => {
  await withServer(async (base) => {
    const bad = await fetch(`${base}/api/push/subscribe`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ endpoint: "not a url" }),
    });
    assert.equal(bad.status, 400);

    const ok = await fetch(`${base}/api/push/subscribe`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(SUB),
    });
    assert.equal(ok.status, 200);

    const status = (await (await fetch(`${base}/api/push/status`)).json()) as { configured: boolean; subscriptions: number };
    assert.equal(status.configured, false);
    assert.equal(status.subscriptions, 1);

    const removed = await fetch(`${base}/api/push/subscribe`, {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(SUB),
    });
    assert.equal(removed.status, 200);
    const after = (await (await fetch(`${base}/api/push/status`)).json()) as { subscriptions: number };
    assert.equal(after.subscriptions, 0);
  });
});

test("push send: returns 501 guidance when VAPID keys are not configured", async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/push/send`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "Test", body: "Hello" }),
    });
    assert.equal(res.status, 501);
    const body = (await res.json()) as { error: string };
    assert.match(body.error, /VAPID/);
  });
});
