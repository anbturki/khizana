import { createLogger } from "@anbase/logger";
import type { Recipient } from "../core/channel-sender";
import {
  type ChannelProvider,
  CONTRACT_MESSAGE,
  describeChannelSenderContract,
} from "../core/channel-sender.contract";
import type { PushTransport, VapidConfig } from "../core/push-transport";
import { createMemoryPushSubscriptions } from "../testing/memory-push-subscriptions";
import { createMemoryPushTransport } from "../testing/memory-push-transport";
import { createPushSender } from "./push-sender";
import type { HttpFetch } from "./telegram-bot-api";
import { createWebcryptoPushTransport } from "./webcrypto-push-transport";

const logger = createLogger({ name: "push-sender-test", level: "silent" });
const ENDPOINT = "https://fcm.googleapis.com/fcm/send/device-1";
const CREATED = 201;
const FORBIDDEN = 403;
const SERVICE_UNAVAILABLE = 503;
const P256 = { name: "ECDSA", namedCurve: "P-256" } as const;
const ECDH = { name: "ECDH", namedCurve: "P-256" } as const;
const AUTH_SECRET_BYTES = 16;

const reachable: Recipient = { userId: "user-1", name: "Sam", role: "editor", addresses: {} };
const unreachable: Recipient = { ...reachable, userId: "user-2" };

function base64Url(bytes: ArrayBuffer | Uint8Array): string {
  return Buffer.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)).toString(
    "base64url",
  );
}

async function vapidKeys(): Promise<VapidConfig> {
  const pair = await crypto.subtle.generateKey(P256, true, ["sign", "verify"]);
  const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  const raw = await crypto.subtle.exportKey("raw", pair.publicKey);
  if (jwk.d === undefined) throw new Error("The generated key has no private scalar.");
  return { subject: "mailto:ops@khizana.test", publicKey: base64Url(raw), privateKey: jwk.d };
}

async function browserKeys() {
  const pair = await crypto.subtle.generateKey(ECDH, true, ["deriveBits"]);
  const raw = await crypto.subtle.exportKey("raw", pair.publicKey);
  const auth = crypto.getRandomValues(new Uint8Array(AUTH_SECRET_BYTES));
  return { p256dh: base64Url(raw), auth: base64Url(auth) };
}

const vapid = await vapidKeys();
const keys = await browserKeys();

/** A push service on the wire: 201 unless told otherwise. */
function createRecordingPushService(): ChannelProvider & { readonly fetch: HttpFetch } {
  let next: number | null = null;
  let delivered = 0;
  return {
    async fetch() {
      const status = next ?? CREATED;
      next = null;
      if (status === CREATED) delivered += 1;
      return new Response(null, { status });
    },
    get delivered() {
      return delivered;
    },
    rejectNext() {
      next = FORBIDDEN;
    },
    failNext() {
      next = SERVICE_UNAVAILABLE;
    },
  };
}

function harness(transport: PushTransport, provider: ChannelProvider) {
  const subscriptions = createMemoryPushSubscriptions([
    {
      workspaceId: CONTRACT_MESSAGE.workspaceId,
      userId: reachable.userId,
      endpoint: ENDPOINT,
      ...keys,
      expirationTime: null,
      userAgent: null,
    },
  ]);
  const sender = createPushSender({ subscriptions, transport, clock: () => new Date(), logger });
  return { sender, provider, reachable, unreachable };
}

describeChannelSenderContract("push, memory transport", () => {
  const transport = createMemoryPushTransport();
  return harness(transport, transport);
});

describeChannelSenderContract("push, web push transport", () => {
  const service = createRecordingPushService();
  const transport = createWebcryptoPushTransport({
    vapid,
    fetch: service.fetch,
    clock: () => new Date(),
    logger,
  });
  return harness(transport, service);
});
