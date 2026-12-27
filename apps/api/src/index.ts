import "dotenv/config";
import express from "express";
import cors from "cors";
import { z } from "zod";

const app = express();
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
  // Server-side AI endpoint placeholder. In production this would authenticate, enforce quota,
  // call the configured provider with structured tool schemas, and return validated actions.
  if (!process.env.OPENAI_API_KEY) {
    return res.status(501).json({
      ok: false,
      error: "No server AI provider configured. The web app uses local deterministic parsing and supports BYOK/provider configuration. Set OPENAI_API_KEY for server AI."
    });
  }
  return res.status(501).json({ ok: false, error: "Server AI provider wiring is scaffolded; configure provider adapter before enabling." });
});

app.listen(port, () => {
  console.log(`Household API listening on http://localhost:${port}`);
});
