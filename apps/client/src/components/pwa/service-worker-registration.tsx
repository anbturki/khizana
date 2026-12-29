"use client";

import { useEffect } from "react";
import { PWA } from "@/lib/pwa";

/** Registers the offline-page service worker in production builds; development stays without one. */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    void navigator.serviceWorker.register(PWA.serviceWorkerPath, { scope: "/" });
  }, []);
  return null;
}
