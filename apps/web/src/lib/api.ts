/**
 * Client for the optional Household OS API (apps/api).
 * Everything degrades honestly when NEXT_PUBLIC_API_URL is not configured:
 * callers get { ok: false, error } instead of a fake success.
 */

export function apiBase(): string | null {
  const url = process.env.NEXT_PUBLIC_API_URL;
  return url ? url.replace(/\/+$/, "") : null;
}

export type ApiResult = { ok: boolean; error?: string };

async function postJson(path: string, body: unknown, method: "POST" | "DELETE" = "POST"): Promise<ApiResult & Record<string, unknown>> {
  const base = apiBase();
  if (!base) return { ok: false, error: "No API configured (NEXT_PUBLIC_API_URL is not set). Household data stays on this device." };
  try {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) return { ok: false, error: typeof data.error === "string" ? data.error : `API request failed (${res.status}).` };
    return { ok: true, ...data };
  } catch {
    return { ok: false, error: "Could not reach the household API. Check NEXT_PUBLIC_API_URL and that the API is running." };
  }
}

export function sendInviteEmail(args: { to: string; householdName?: string; inviterName?: string }): Promise<ApiResult> {
  return postJson("/api/email/invite", args);
}

export type PushSubscriptionJson = { endpoint: string; keys: { p256dh: string; auth: string } };

export function registerPushSubscription(sub: PushSubscriptionJson): Promise<ApiResult> {
  return postJson("/api/push/subscribe", sub);
}

export function unregisterPushSubscription(sub: PushSubscriptionJson): Promise<ApiResult> {
  return postJson("/api/push/subscribe", sub, "DELETE");
}

export function sendPushNotification(payload: { title?: string; body?: string; url?: string }): Promise<ApiResult & Record<string, unknown>> {
  return postJson("/api/push/send", payload);
}
