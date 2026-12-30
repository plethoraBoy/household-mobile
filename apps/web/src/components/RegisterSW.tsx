"use client";

import { useEffect } from "react";

/** Registers the PWA service worker in production builds only. */
export function RegisterSW() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Offline support is progressive enhancement; the app works without it.
    });
  }, []);
  return null;
}
