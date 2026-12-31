import "dotenv/config";
import express from "express";
import type { NextFunction, Request, Response } from "express";
import cors from "cors";
import { z } from "zod";
import nodemailer from "nodemailer";
import * as webpush from "web-push";
import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import { getStore, type SyncOpRecord } from "./store.js";
import { attachUser, authRequired, authStatus, checkHouseholdAccess, googleCallback, googleStart, googleConfigured, logout } from "./auth.js";

export const app = express();
const port = Number(process.env.PORT || 4000);
const store = getStore();

/* ----------------------------- Security & request context ----------------------------- */

app.use((req: Request, res: Response, next: NextFunction) => {
  req.requestId = req.header("x-request-id") || randomUUID();
  res.setHeader("X-Request-Id", req.requestId);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Cross-Origin-Resource-Policy", "same-site");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (req.path.startsWith("/api/auth")) res.setHeader("Cache-Control", "no-store");
  const started = Date.now();
  res.on("finish", () => {
    console.log(JSON.stringify({
      level: res.statusCode >= 500 ? "error" : "info",
      msg: "request",
      reqId: req.requestId,
      method: req.method,
      path: req.path,
      status: res.statusCode,
      ms: Date.now() - started,
    }));
  });
  next();
});

function rateLimiter(windowMs: number, max: number, label: string) {
  const hits = new Map<string, number[]>();
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${label}:${req.ip || "unknown"}`;
    const now = Date.now();
    const recent = (hits.get(key) ?? []).filter(t => now - t < windowMs);
    if (recent.length >= max) {
      res.setHeader("Retry-After", String(Math.ceil((recent[0] + windowMs - now) / 1000)));
      return res.status(429).json({ ok: false, error: "Too many requests. Please try again shortly." });
    }
    recent.push(now);
    hits.set(key, recent);
    next();
  };
}
const generalRateLimit = rateLimiter(60_000, Number(process.env.RATE_LIMIT_MAX || 600), "api");
const authRateLimit = rateLimiter(10 * 60_000, Number(process.env.AUTH_RATE_LIMIT_MAX || 30), "auth");

const allowedOrigins = (process.env.CORS_ORIGIN || "http://localhost:3000").split(",").map(s => s.trim()).filter(Boolean);
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) callback(null, true);
    else callback(null, false);
  },
  credentials: true,
}));
app.use(express.json({ limit: process.env.BODY_LIMIT || "2mb" }));

/* ----------------------------- Health & auth ----------------------------- */

app.get("/api/health", async (_req, res) => {
  let storage: string = store.kind;
  try { await store.ready(); } catch { storage = `${store.kind} (unreachable)`; }
  res.json({ ok: true, service: "household-api", time: new Date().toISOString(), storage, authRequired: authRequired(), googleConfigured: googleConfigured() });
});

app.get("/api/auth/status", (req, res) => { void authStatus(req, res); });
app.get("/api/auth/google/start", authRateLimit, (req, res) => { googleStart(req, res); });
app.get("/api/auth/google/callback", authRateLimit, (req, res) => { void googleCallback(req, res); });
app.post("/api/auth/logout", authRateLimit, (req, res) => { void logout(req, res); });

/* ----------------------------- Sync (per-operation acks) ----------------------------- */

const MAX_OP_PAYLOAD_BYTES = 256 * 1024;
const syncOpInputSchema = z.object({
  id: z.string().min(1).max(128),
  householdId: z.string().min(1).max(128),
  entityType: z.string().min(1).max(64),
  entityId: z.string().min(1).max(128),
  operation: z.enum(["create", "update", "delete"]),
  payload: z.unknown().optional(),
  baseVersion: z.number().int().nonnegative().optional(),
  operationVersion: z.number().int().nonnegative().optional(),
  createdAt: z.string().max(64).optional(),
});
const syncPushSchema = z.object({
  deviceId: z.string().max(128).optional(),
  operations: z.array(syncOpInputSchema).min(1).max(500),
});
type SyncPushOp = z.infer<typeof syncOpInputSchema>;
type OpAck = { id: string; status: "accepted" | "duplicate" | "conflict" | "rejected"; serverSeq?: number; error?: string };

app.post("/api/sync/push", generalRateLimit, attachUser, async (req, res) => {
  const parsed = syncPushSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "Invalid sync payload." });
  const { deviceId, operations } = parsed.data;
  const acks = new Map<string, OpAck>();
  const toInsert: Omit<SyncOpRecord, "serverSeq">[] = [];
  const seenInBatch = new Set<string>();
  const enrolled = new Set<string>();

  for (const op of operations as SyncPushOp[]) {
    if (seenInBatch.has(op.id)) { acks.set(op.id, { id: op.id, status: "duplicate" }); continue; }
    seenInBatch.add(op.id);
    const payloadBytes = Buffer.byteLength(JSON.stringify(op.payload ?? null), "utf8");
    if (payloadBytes > MAX_OP_PAYLOAD_BYTES) {
      acks.set(op.id, { id: op.id, status: "rejected", error: "Operation payload is too large." });
      continue;
    }
    const access = await checkHouseholdAccess(req, op.householdId);
    if (access === "deny") {
      acks.set(op.id, { id: op.id, status: "rejected", error: "You are not a member of this household." });
      continue;
    }
    if (access === "bootstrap-owner" && req.user && !enrolled.has(op.householdId)) {
      await store.addMembership(req.user.id, op.householdId, "owner");
      enrolled.add(op.householdId);
    }
    const duplicate = await store.hasSyncOp(op.id);
    if (duplicate) {
      acks.set(op.id, { id: op.id, status: "duplicate", serverSeq: duplicate.serverSeq });
      continue;
    }
    if (op.operation !== "create" && op.baseVersion != null) {
      const latest = await store.latestEntityVersion(op.householdId, op.entityType, op.entityId);
      if (latest != null && op.baseVersion < latest) {
        acks.set(op.id, { id: op.id, status: "conflict", error: "A newer version of this record already exists on the server." });
        continue;
      }
    }
    toInsert.push({
      id: op.id,
      householdId: op.householdId,
      deviceId: deviceId ?? null,
      entityType: op.entityType,
      entityId: op.entityId,
      operation: op.operation,
      payload: op.payload ?? null,
      baseVersion: op.baseVersion ?? null,
      operationVersion: op.operationVersion ?? null,
      createdAt: op.createdAt ?? null,
    });
  }

  const inserted = toInsert.length ? await store.insertSyncOps(toInsert) : [];
  const seqById = new Map(inserted.map(o => [o.id, o.serverSeq]));
  for (const op of toInsert) {
    const seq = seqById.get(op.id);
    if (seq != null) acks.set(op.id, { id: op.id, status: "accepted", serverSeq: seq });
  }
  const results = operations.map(op => acks.get(op.id) ?? { id: op.id, status: "rejected" as const, error: "Operation was not processed." });
  const accepted = results.filter(r => r.status === "accepted" || r.status === "duplicate").length;
  res.json({ ok: true, accepted, results });
});

app.get("/api/sync/pull", generalRateLimit, attachUser, async (req, res) => {
  const householdId = String(req.query.householdId || "");
  if (!householdId) return res.status(400).json({ ok: false, error: "householdId is required." });
  const access = await checkHouseholdAccess(req, householdId);
  if (access === "deny") return res.status(403).json({ ok: false, error: "You are not a member of this household." });
  if (access === "bootstrap-owner" && req.user) await store.addMembership(req.user.id, householdId, "owner");

  const sinceSeqRaw = req.query.sinceSeq;
  const sinceRaw = String(req.query.since || "");
  let items: SyncOpRecord[];
  let cursor: number;
  if (typeof sinceSeqRaw === "string" && sinceSeqRaw !== "" && Number.isFinite(Number(sinceSeqRaw))) {
    const sinceSeq = Math.max(0, Math.floor(Number(sinceSeqRaw)));
    items = await store.pullSyncOps(householdId, sinceSeq, 1000);
    cursor = items.length ? items[items.length - 1].serverSeq : sinceSeq;
  } else {
    const all = await store.pullSyncOps(householdId, 0, 1000);
    items = sinceRaw ? all.filter(o => (o.createdAt || "") > sinceRaw) : all;
    cursor = items.length ? items[items.length - 1].serverSeq : (all.length ? all[all.length - 1].serverSeq : 0);
  }
  res.json({ ok: true, operations: items, serverTime: new Date().toISOString(), cursor });
});

/* ----------------------------- AI command (real provider adapter) ----------------------------- */

const AI_TOOLS = ["create_event", "create_chore", "add_shopping_item", "create_transaction", "create_bill", "add_note", "meal_plan", "search", "summary"] as const;
const aiCommandInputSchema = z.object({
  text: z.string().trim().min(1).max(4000),
  householdId: z.string().max(128).optional(),
});
const aiCommandOutputSchema = z.object({
  actions: z.array(z.object({
    tool: z.enum(AI_TOOLS),
    args: z.record(z.unknown()),
  })).max(10),
});

app.post("/api/ai/command", generalRateLimit, attachUser, async (req, res) => {
  if (!process.env.OPENAI_API_KEY) {
    return res.status(501).json({
      ok: false,
      error: "No server AI provider configured. Set OPENAI_API_KEY on the API to enable server AI; the web app's local deterministic parser remains available.",
    });
  }
  const parsed = aiCommandInputSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "A command text (1–4000 characters) is required." });
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
  const system = [
    "You are the Household OS assistant. Convert the user's household request into structured actions.",
    'Respond with ONLY a JSON object: {"actions":[{"tool":"...","args":{...}}]}.',
    `Tools: ${AI_TOOLS.join(", ")}.`,
    "Examples: create_event {title,start,end,location?}; create_chore {title,dueDate?}; add_shopping_item {name,quantity?}; create_transaction {type:'expense'|'income',amountMinor,currency,category,description,date}; create_bill {name,amountMinor,currency,dueDate}; add_note {title,body}; search {query}; summary {}.",
    "Amounts are integer minor units (paise/cents). Use ISO dates. If the request is a question, use summary or search. Never invent amounts or dates that were not provided — omit optional fields instead.",
  ].join("\n");
  let providerRes: globalThis.Response;
  try {
    providerRes = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: parsed.data.text },
        ],
      }),
      signal: AbortSignal.timeout(15000),
    });
  } catch (err) {
    console.error(JSON.stringify({ level: "error", msg: "ai provider unreachable", reqId: req.requestId, err: err instanceof Error ? err.name : String(err) }));
    return res.status(502).json({ ok: false, error: "AI provider is unavailable. Please try again." });
  }
  if (!providerRes.ok) {
    console.error(JSON.stringify({ level: "error", msg: "ai provider error", reqId: req.requestId, status: providerRes.status }));
    return res.status(502).json({ ok: false, error: "AI provider returned an error." });
  }
  const body = await providerRes.json().catch(() => null) as { choices?: { message?: { content?: string } }[] } | null;
  const content = body?.choices?.[0]?.message?.content ?? "";
  let json: unknown;
  try { json = JSON.parse(content); } catch { return res.status(502).json({ ok: false, error: "AI provider returned an invalid response." }); }
  const validated = aiCommandOutputSchema.safeParse(json);
  if (!validated.success) return res.status(502).json({ ok: false, error: "AI provider returned an invalid response." });
  return res.json({ ok: true, provider: "openai", model, actions: validated.data.actions });
});

/* ----------------------------- Email invites (SMTP) ----------------------------- */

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
app.post("/api/email/invite", generalRateLimit, attachUser, async (req, res) => {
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
  const fromName = inviterName?.trim() || req.user?.name || undefined;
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
    console.error(JSON.stringify({ level: "error", msg: "invite email failed", reqId: req.requestId, err: err instanceof Error ? err.message : String(err) }));
    res.status(502).json({ ok: false, error: "The mail server could not send the invitation. Check SMTP configuration and try again." });
  }
});

/* ----------------------------- Web Push ----------------------------- */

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
app.get("/api/push/status", async (_req, res) => {
  const subs = await store.listPushSubscriptions();
  res.json({ ok: true, configured: isPushConfigured(), subscriptions: subs.length, publicKey: isPushConfigured() ? process.env.VAPID_PUBLIC_KEY : null });
});
app.post("/api/push/subscribe", generalRateLimit, attachUser, async (req, res) => {
  const parsed = pushSubSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "A valid push subscription (endpoint + keys) is required." });
  await store.putPushSubscription({ endpoint: parsed.data.endpoint, keys: parsed.data.keys, userId: req.user?.id ?? null });
  const subs = await store.listPushSubscriptions();
  res.json({ ok: true, configured: isPushConfigured(), subscriptions: subs.length });
});
app.delete("/api/push/subscribe", generalRateLimit, attachUser, async (req, res) => {
  const parsed = pushSubSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "A valid push subscription (endpoint + keys) is required." });
  const removed = await store.deletePushSubscription(parsed.data.endpoint);
  const subs = await store.listPushSubscriptions();
  res.json({ ok: true, removed, subscriptions: subs.length });
});
const pushSendSchema = z.object({
  title: z.string().max(120).optional(),
  body: z.string().max(500).optional(),
  url: z.string().max(500).optional(),
});
app.post("/api/push/send", generalRateLimit, async (req, res) => {
  const parsed = pushSendSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: "Invalid push payload." });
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
  const subscriptions = await store.listPushSubscriptions();
  let sent = 0;
  const failed: string[] = [];
  for (const sub of subscriptions) {
    try {
      await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, payload);
      sent++;
    } catch (err: any) {
      failed.push(sub.endpoint);
      if (err?.statusCode === 404 || err?.statusCode === 410) await store.deletePushSubscription(sub.endpoint);
    }
  }
  const remaining = await store.listPushSubscriptions();
  res.json({ ok: true, sent, failed: failed.length, subscriptions: remaining.length });
});

/* ----------------------------- 404 & error handling ----------------------------- */

app.use((req, res) => {
  res.status(404).json({ ok: false, error: "Not found." });
});

// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
  console.error(JSON.stringify({
    level: "error",
    msg: "unhandled error",
    reqId: req.requestId,
    err: err instanceof Error ? err.message : String(err),
  }));
  if (!res.headersSent) res.status(500).json({ ok: false, error: "Internal server error." });
});

// Only listen when run directly (not when imported by tests).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  store.ready().then(() => {
    app.listen(port, () => {
      console.log(JSON.stringify({ msg: "Household API listening", url: `http://localhost:${port}`, storage: store.kind, authRequired: authRequired() }));
    });
  }).catch((err) => {
    console.error(JSON.stringify({ level: "error", msg: "storage initialisation failed", err: err instanceof Error ? err.message : String(err) }));
    process.exit(1);
  });
}
