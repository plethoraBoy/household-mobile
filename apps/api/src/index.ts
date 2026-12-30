import "dotenv/config";
import express from "express";
import cors from "cors";
import { z } from "zod";
import nodemailer from "nodemailer";
import * as webpush from "web-push";
import { pathToFileURL } from "node:url";

export const app = express();
const port = Number(process.env.PORT || 4000);
const origin = process.env.CORS_ORIGIN || "http://localhost:3000";

app.use(cors({ origin, credentials: true }));
app.use(express.json({ limit: "2mb" }));

// In-memory sync store (demo). Production should persist to Postgres with idempotency keys.
const syncOps: any[] = [];

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "household-api", time: new Date().toISOString() });
});

app.get("/api/auth/status", (req, res) => {
  // Placeholder: real implementation uses session cookies + Google OIDC.
  res.json({
    authenticated: false,
    mode: "local-first",
    googleConfigured: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    message: "Google OAuth is optional. Configure GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET to enable cloud sign-in."
  });
});

app.get("/api/auth/google/start", (_req, res) => {
  if (!process.env.GOOGLE_CLIENT_ID) {
    return res.status(501).json({ ok: false, error: "Google OAuth not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET." });
  }
  // Real implementation: generate state+PKCE, redirect to Google authorization endpoint.
  return res.status(501).json({ ok: false, error: "Google OAuth redirect flow is scaffolded but requires environment configuration and HTTPS callback setup. See README.md." });
});

const syncPushSchema = z.object({
  operations: z.array(z.object({
    id: z.string(),
    householdId: z.string(),
    entityType: z.string(),
    entityId: z.string(),
    operation: z.enum(["create","update","delete"]),
    payload: z.unknown().optional(),
    baseVersion: z.number().optional(),
    operationVersion: z.number().optional(),
    createdAt: z.string().optional(),
  }))
});

app.post("/api/sync/push", (req, res) => {
  const parsed = syncPushSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: parsed.error.flatten() });
  // Idempotent by op id
  const existing = new Set(syncOps.map(o => o.id));
  let accepted = 0;
  for (const op of parsed.data.operations) {
    if (existing.has(op.id)) continue;
    syncOps.push({ ...op, receivedAt: new Date().toISOString() });
    accepted++;
  }
  res.json({ ok: true, accepted, totalReceived: syncOps.length });
});

app.get("/api/sync/pull", (req, res) => {
  const householdId = String(req.query.householdId || "");
  const since = String(req.query.since || "");
  const items = syncOps.filter(o => (!householdId || o.householdId === householdId) && (!since || (o.createdAt || "") > since));
  res.json({ ok: true, operations: items, serverTime: new Date().toISOString() });
});

app.post("/api/ai/command", (req, res) => {
  // Server-side AI endpoint placeholder. In production this would authenticate,
  // call the configured provider with structured tool schemas, and return validated actions.
  if (!process.env.OPENAI_API_KEY) {
    return res.status(501).json({
      ok: false,
      error: "No server AI provider configured. The web app uses local deterministic parsing and supports BYOK/provider configuration. Set OPENAI_API_KEY for server AI."
    });
  }
  return res.status(501).json({ ok: false, error: "Server AI provider wiring is scaffolded; configure provider adapter before enabling." });
});

// ---------------------------------------------------------------------------
// Email (SMTP) — real sending when SMTP_* env vars are configured.
// ---------------------------------------------------------------------------

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

export function isEmailConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.MAIL_FROM);
}

function createMailTransport() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || "" } : undefined,
  });
}

const inviteEmailSchema = z.object({
  to: z.string().email(),
  householdName: z.string().max(120).optional(),
  inviterName: z.string().max(80).optional(),
});

app.post("/api/email/invite", async (req, res) => {
  const parsed = inviteEmailSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "A valid recipient email address is required." });
  if (!isEmailConfigured()) {
    return res.status(501).json({
      ok: false,
      error: "Email delivery is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and MAIL_FROM in the API environment (see INTEGRATIONS.md).",
    });
  }
  const { to, householdName, inviterName } = parsed.data;
  const house = householdName?.trim() || "your household";
  const fromName = inviterName?.trim();
  try {
    await createMailTransport().sendMail({
      from: process.env.MAIL_FROM,
      to,
      subject: `You've been invited to ${house} on Household OS`,
      text: `${fromName ? `${fromName} invited you` : "You've been invited"} to join ${house} on Household OS.\nOpen Household OS and use Sharing/Invite details from your household member to join.\nIf you did not expect this, you can ignore this email.`,
      html: `<p>${fromName ? `${escapeHtml(fromName)} invited you` : "You've been invited"} to join <strong>${escapeHtml(house)}</strong> on Household OS.</p><p>Open Household OS to get started. If you did not expect this, you can ignore this email.</p>`,
    });
    res.json({ ok: true, sentTo: to });
  } catch (err) {
    console.error("invite email failed", err);
    res.status(502).json({ ok: false, error: "The mail server could not send the invitation. Check SMTP configuration and try again." });
  }
});

// ---------------------------------------------------------------------------
// Web Push — subscriptions stored in memory (demo store, like sync ops);
// sending is real when VAPID keys are configured.
// ---------------------------------------------------------------------------

export type PushSubscriptionRecord = { endpoint: string; keys: { p256dh: string; auth: string } };
export const pushSubscriptions = new Map<string, PushSubscriptionRecord>();

export function isPushConfigured(): boolean {
  return Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

function configurePush() {
  if (!isPushConfigured()) return false;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:admin@example.com", process.env.VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
  return true;
}

const pushSubSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({ p256dh: z.string().min(1), auth: z.string().min(1) }),
});

app.get("/api/push/status", (_req, res) => {
  res.json({ ok: true, configured: isPushConfigured(), subscriptions: pushSubscriptions.size, publicKey: isPushConfigured() ? process.env.VAPID_PUBLIC_KEY : null });
});

app.post("/api/push/subscribe", (req, res) => {
  const parsed = pushSubSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "A valid push subscription (endpoint + keys) is required." });
  pushSubscriptions.set(parsed.data.endpoint, parsed.data);
  res.json({ ok: true, configured: isPushConfigured(), subscriptions: pushSubscriptions.size });
});

app.delete("/api/push/subscribe", (req, res) => {
  const parsed = pushSubSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "A valid push subscription (endpoint + keys) is required." });
  const removed = pushSubscriptions.delete(parsed.data.endpoint);
  res.json({ ok: true, removed, subscriptions: pushSubscriptions.size });
});

const pushSendSchema = z.object({
  title: z.string().max(120).optional(),
  body: z.string().max(500).optional(),
  url: z.string().max(500).optional(),
});

app.post("/api/push/send", async (req, res) => {
  const parsed = pushSendSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: parsed.error.flatten() });
  if (process.env.PUSH_API_TOKEN && req.header("x-push-token") !== process.env.PUSH_API_TOKEN) {
    return res.status(401).json({ ok: false, error: "A valid x-push-token header is required." });
  }
  if (!configurePush()) {
    return res.status(501).json({
      ok: false,
      error: "Push sending is not configured. Set VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in the API environment (see INTEGRATIONS.md).",
    });
  }
  const payload = JSON.stringify({
    title: parsed.data.title || "Household OS",
    body: parsed.data.body || "You have an update in your household.",
    url: parsed.data.url || "/",
  });
  let sent = 0;
  const failed: string[] = [];
  for (const sub of [...pushSubscriptions.values()]) {
    try {
      await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, payload);
      sent++;
    } catch (err: any) {
      failed.push(sub.endpoint);
      if (err?.statusCode === 404 || err?.statusCode === 410) pushSubscriptions.delete(sub.endpoint);
    }
  }
  res.json({ ok: true, sent, failed: failed.length, subscriptions: pushSubscriptions.size });
});

// Only listen when run directly (not when imported by tests).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  app.listen(port, () => {
    console.log(`Household API listening on http://localhost:${port}`);
  });
}
