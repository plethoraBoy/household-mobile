import { createHash, createPublicKey, randomBytes, verify as cryptoVerify } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { getStore, type UserRecord } from "./store.js";

export const SESSION_COOKIE = "hos_session";
const STATE_COOKIE = "hos_oauth_state";
const VERIFIER_COOKIE = "hos_oauth_verifier";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- Express Request augmentation requires the global Express namespace
  namespace Express {
    interface Request {
      user?: UserRecord;
      requestId?: string;
    }
  }
}

export function authRequired(): boolean {
  return process.env.AUTH_REQUIRED === "true" || Boolean(process.env.GOOGLE_CLIENT_ID);
}
export function googleConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
function newOpaqueToken(): string {
  return randomBytes(32).toString("base64url");
}
function isSecureRequest(req: Request): boolean {
  const proto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
  return proto === "https" || req.protocol === "https";
}
function parseCookies(req: Request): Record<string, string> {
  const out: Record<string, string> = {};
  const header = req.headers.cookie || "";
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0) out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}
function cookieHeader(name: string, value: string, maxAgeSeconds: number, secure: boolean): string {
  const parts = [`${name}=${encodeURIComponent(value)}`, "Path=/", "HttpOnly", "SameSite=Lax", `Max-Age=${maxAgeSeconds}`];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}
export function setSessionCookie(req: Request, res: Response, token: string) {
  res.setHeader("Set-Cookie", cookieHeader(SESSION_COOKIE, token, Math.floor(SESSION_TTL_MS / 1000), isSecureRequest(req)));
}
export function clearSessionCookie(req: Request, res: Response) {
  res.setHeader("Set-Cookie", cookieHeader(SESSION_COOKIE, "", 0, isSecureRequest(req)));
}

export async function getSessionUser(req: Request): Promise<UserRecord | null> {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token) return null;
  const store = getStore();
  const session = await store.getSession(hashToken(token));
  if (!session) return null;
  return store.getUser(session.userId);
}

/** Attaches req.user when a valid session exists; rejects with 401 when auth is required and absent. */
export async function attachUser(req: Request, res: Response, next: NextFunction) {
  try {
    const user = await getSessionUser(req);
    if (user) req.user = user;
    if (!user && authRequired()) {
      return res.status(401).json({ ok: false, error: "Authentication required. Sign in with Google (see /api/auth/status)." });
    }
    next();
  } catch (err) {
    console.error(JSON.stringify({ level: "error", msg: "auth middleware failed", reqId: req.requestId, err: err instanceof Error ? err.message : String(err) }));
    return res.status(500).json({ ok: false, error: "Internal server error." });
  }
}

function appOrigin(): string {
  const raw = process.env.WEB_APP_URL || process.env.CORS_ORIGIN || "http://localhost:3000";
  return raw.split(",")[0].trim().replace(/\/$/, "");
}
function redirectUri(): string {
  return process.env.GOOGLE_REDIRECT_URI || `${appOrigin()}/api/auth/google/callback`;
}

/** GET /api/auth/google/start — redirects to Google with state + PKCE. */
export function googleStart(req: Request, res: Response) {
  if (!googleConfigured()) {
    return res.status(501).json({ ok: false, error: "Google OAuth not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET." });
  }
  const state = newOpaqueToken();
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const secure = isSecureRequest(req);
  res.setHeader("Set-Cookie", [
    cookieHeader(STATE_COOKIE, state, 600, secure),
    cookieHeader(VERIFIER_COOKIE, verifier, 600, secure),
  ]);
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    access_type: "offline",
    prompt: "select_account",
  });
  return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
}

type Jwk = { kid?: string; kty?: string; n: string; e: string; alg?: string; use?: string };
let jwksCache: { keys: Jwk[]; expiresAt: number } | null = null;
async function fetchGoogleJwks(): Promise<Jwk[]> {
  if (jwksCache && jwksCache.expiresAt > Date.now()) return jwksCache.keys;
  const res = await fetch("https://www.googleapis.com/oauth2/v3/certs", { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error("Could not fetch Google signing keys.");
  const body = await res.json() as { keys: Jwk[] };
  const maxAge = 3600;
  jwksCache = { keys: body.keys ?? [], expiresAt: Date.now() + maxAge * 1000 };
  return jwksCache.keys;
}

function b64urlDecodeToBuffer(s: string): Buffer {
  const normalized = s.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  return Buffer.from(padded, "base64");
}

/** Verifies a Google ID token (RS256 signature via Google JWKS + iss/aud/exp/email). */
export async function verifyGoogleIdToken(idToken: string, clientId: string) {
  const segments = idToken.split(".");
  if (segments.length !== 3) throw new Error("Malformed ID token.");
  const [headerB64, payloadB64, signatureB64] = segments;
  const header = JSON.parse(b64urlDecodeToBuffer(headerB64).toString("utf8")) as { kid?: string; alg?: string };
  if (header.alg !== "RS256" || !header.kid) throw new Error("Unexpected ID token algorithm.");
  const keys = await fetchGoogleJwks();
  const jwk = keys.find(k => k.kid === header.kid);
  if (!jwk) throw new Error("Unknown signing key.");
  const publicKey = createPublicKey({ key: jwk as never, format: "jwk" });
  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`);
  const ok = cryptoVerify("RSA-SHA256", signingInput, publicKey, b64urlDecodeToBuffer(signatureB64));
  if (!ok) throw new Error("ID token signature verification failed.");
  const payload = JSON.parse(b64urlDecodeToBuffer(payloadB64).toString("utf8")) as Record<string, unknown>;
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (payload.iss !== "https://accounts.google.com" && payload.iss !== "accounts.google.com") throw new Error("Invalid token issuer.");
  if (payload.aud !== clientId) throw new Error("Invalid token audience.");
  if (typeof payload.exp !== "number" || payload.exp <= nowSeconds) throw new Error("ID token expired.");
  if (typeof payload.email !== "string" || !payload.email.includes("@")) throw new Error("ID token has no email.");
  if (payload.email_verified !== undefined && payload.email_verified !== true && payload.email_verified !== "true") {
    throw new Error("Email address is not verified.");
  }
  return {
    email: payload.email.toLowerCase(),
    name: typeof payload.name === "string" ? payload.name : null,
    picture: typeof payload.picture === "string" ? payload.picture : null,
    sub: typeof payload.sub === "string" ? payload.sub : "",
  };
}

/** GET /api/auth/google/callback — exchanges the code, verifies the ID token, creates a session. */
export async function googleCallback(req: Request, res: Response) {
  if (!googleConfigured()) {
    return res.status(501).json({ ok: false, error: "Google OAuth not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET." });
  }
  const code = typeof req.query.code === "string" ? req.query.code : "";
  const state = typeof req.query.state === "string" ? req.query.state : "";
  const cookies = parseCookies(req);
  if (!code) return res.status(400).json({ ok: false, error: "Missing authorization code." });
  if (!state || state !== cookies[STATE_COOKIE]) return res.status(400).json({ ok: false, error: "Invalid OAuth state." });
  const verifier = cookies[VERIFIER_COOKIE];
  if (!verifier) return res.status(400).json({ ok: false, error: "Missing PKCE verifier." });
  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID!,
        client_secret: process.env.GOOGLE_CLIENT_SECRET!,
        code,
        grant_type: "authorization_code",
        redirect_uri: redirectUri(),
        code_verifier: verifier,
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!tokenRes.ok) return res.status(401).json({ ok: false, error: "Google token exchange failed." });
    const tokenBody = await tokenRes.json() as { id_token?: string };
    if (!tokenBody.id_token) return res.status(401).json({ ok: false, error: "Google did not return an ID token." });
    const profile = await verifyGoogleIdToken(tokenBody.id_token, process.env.GOOGLE_CLIENT_ID!);
    const store = getStore();
    const user = await store.upsertUserByEmail(profile.email, profile.name, profile.picture);
    const token = newOpaqueToken();
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
    await store.createSession(hashToken(token), user.id, expiresAt);
    setSessionCookie(req, res, token);
    return res.redirect(`${appOrigin()}/?signedIn=1`);
  } catch (err) {
    console.error(JSON.stringify({ level: "error", msg: "google callback failed", reqId: req.requestId, err: err instanceof Error ? err.message : String(err) }));
    return res.status(401).json({ ok: false, error: "Google sign-in failed. Please try again." });
  }
}

/** POST /api/auth/logout — revokes the session server-side and clears the cookie. */
export async function logout(req: Request, res: Response) {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (token) {
    await getStore().deleteSession(hashToken(token)).catch(() => undefined);
  }
  clearSessionCookie(req, res);
  return res.json({ ok: true });
}

export async function authStatus(req: Request, res: Response) {
  const user = await getSessionUser(req).catch(() => null);
  return res.json({
    ok: true,
    authenticated: Boolean(user),
    user: user ? { id: user.id, email: user.email, name: user.name } : null,
    mode: authRequired() ? "cloud" : "local-first",
    authRequired: authRequired(),
    googleConfigured: googleConfigured(),
    message: googleConfigured()
      ? "Use GET /api/auth/google/start to sign in with Google."
      : "Google OAuth is optional. Configure GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET to enable cloud sign-in.",
  });
}

/**
 * Membership gate for a household: returns "allow" | "bootstrap-owner" | "deny".
 * With no signed-in user: deny when auth is required, otherwise allow (dev mode).
 */
export async function checkHouseholdAccess(req: Request, householdId: string): Promise<"allow" | "bootstrap-owner" | "deny"> {
  const user = req.user;
  if (!user) return authRequired() ? "deny" : "allow";
  const store = getStore();
  const role = await store.getMembership(user.id, householdId);
  if (role) return "allow";
  const count = await store.countMemberships(householdId);
  return count === 0 ? "bootstrap-owner" : "deny";
}
