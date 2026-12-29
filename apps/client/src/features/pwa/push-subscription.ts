"use client";

export const PUSH_RESULTS = ["subscribed", "denied", "unavailable"] as const;
export type PushResult = (typeof PUSH_RESULTS)[number];
const [SUBSCRIBED, DENIED, UNAVAILABLE] = PUSH_RESULTS;

export interface PushSubscriptionWire {
  readonly endpoint: string;
  readonly keys: { readonly p256dh: string; readonly auth: string };
  readonly expirationTime: number | null;
}

export function pushSupported(): boolean {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

/** The permission the member gave this site, or null where notifications do not exist. */
export function pushPermission(): NotificationPermission | null {
  if (!pushSupported()) return null;
  return Notification.permission;
}

function applicationServerKey(publicKey: string): Uint8Array<ArrayBuffer> {
  const padded = publicKey.replaceAll("-", "+").replaceAll("_", "/");
  const binary = atob(padded.padEnd(Math.ceil(padded.length / 4) * 4, "="));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!pushSupported()) return null;
  return (await navigator.serviceWorker.getRegistration()) ?? null;
}

export async function currentPushSubscription(): Promise<PushSubscription | null> {
  const active = await registration();
  if (active === null) return null;
  return active.pushManager.getSubscription();
}

export function wireOf(subscription: PushSubscription): PushSubscriptionWire | null {
  const { endpoint, keys, expirationTime } = subscription.toJSON();
  if (endpoint === undefined || keys?.p256dh === undefined || keys.auth === undefined) return null;
  return {
    endpoint,
    keys: { p256dh: keys.p256dh, auth: keys.auth },
    expirationTime: expirationTime ?? null,
  };
}

/** Must run straight from a click: Safari only shows the permission prompt after a user gesture. */
export async function subscribeThisDevice(
  publicKey: string,
): Promise<{ readonly result: PushResult; readonly subscription: PushSubscription | null }> {
  const active = await registration();
  if (active === null) return { result: UNAVAILABLE, subscription: null };
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return { result: DENIED, subscription: null };
  const subscription = await active.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: applicationServerKey(publicKey),
  });
  return { result: SUBSCRIBED, subscription };
}

export async function unsubscribeThisDevice(): Promise<string | null> {
  const subscription = await currentPushSubscription();
  if (subscription === null) return null;
  const { endpoint } = subscription;
  await subscription.unsubscribe();
  return endpoint;
}
