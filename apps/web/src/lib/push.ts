import { getMeta, setMeta } from "@/lib/db";
import { apiBase, registerPushSubscription, unregisterPushSubscription, type PushSubscriptionJson } from "@/lib/api";

/** Web Push subscription lifecycle. Honest states: unsupported, no VAPID key,
 *  permission denied, or subscribed (locally and, when configured, on the API). */

export const PUSH_META_KEY = "push_subscription";

export type PushSubscribeResult =
  | { status: "subscribed"; subscription: PushSubscriptionJson; syncedToApi: boolean }
  | { status: "unsupported" | "no-key" | "denied" | "error"; message: string };

export function isPushSupported(): boolean {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

function vapidPublicKey(): string | null {
  return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || null;
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const normalized = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(normalized);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function ensureRegistration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing) return existing;
  return navigator.serviceWorker.register("/sw.js");
}

function toJson(sub: PushSubscription): PushSubscriptionJson | null {
  const json = sub.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return null;
  return { endpoint: json.endpoint, keys: { p256dh: json.keys.p256dh, auth: json.keys.auth } };
}

export async function getActivePushSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    return (await reg?.pushManager.getSubscription()) ?? null;
  } catch {
    return null;
  }
}

export async function subscribeToPush(): Promise<PushSubscribeResult> {
  if (!isPushSupported()) {
    return { status: "unsupported", message: "This browser does not support Web Push (needs a service worker, PushManager and Notification APIs)." };
  }
  const key = vapidPublicKey();
  if (!key) {
    return { status: "no-key", message: "Push is not configured for this build. Set NEXT_PUBLIC_VAPID_PUBLIC_KEY (and VAPID keys on the API) — see INTEGRATIONS.md." };
  }
  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      return { status: "denied", message: "Notification permission was not granted. Allow notifications for Household OS in your browser settings, then try again." };
    }
    const reg = await ensureRegistration();
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) });
    }
    const json = toJson(sub);
    if (!json) return { status: "error", message: "The browser returned an incomplete push subscription." };
    await setMeta(PUSH_META_KEY, json);
    let syncedToApi = false;
    if (apiBase()) {
      const res = await registerPushSubscription(json);
      syncedToApi = res.ok;
    }
    return { status: "subscribed", subscription: json, syncedToApi };
  } catch (err) {
    return { status: "error", message: `Push subscription failed: ${err instanceof Error ? err.message : "unknown error"}` };
  }
}

export async function unsubscribeFromPush(): Promise<{ ok: boolean; message: string }> {
  const stored = (await getMeta<PushSubscriptionJson>(PUSH_META_KEY).catch(() => undefined)) ?? null;
  try {
    const sub = await getActivePushSubscription();
    if (sub) await sub.unsubscribe();
  } catch {
    // Fall through: still clear local/API state below.
  }
  await setMeta(PUSH_META_KEY, null).catch(() => {});
  if (stored) await unregisterPushSubscription(stored).catch(() => {});
  return { ok: true, message: "Push notifications turned off on this device." };
}

/** Shows a real notification through the registered service worker. */
export async function showLocalNotification(title: string, body: string): Promise<boolean> {
  if (!isPushSupported() || Notification.permission !== "granted") return false;
  try {
    const reg = await ensureRegistration();
    await reg.showNotification(title, { body, icon: "/icon-192.png", data: { url: "/" } });
    return true;
  } catch {
    return false;
  }
}
