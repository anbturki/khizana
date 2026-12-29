export const PUSH_URGENCIES = ["low", "normal", "high"] as const;
export type PushUrgency = (typeof PUSH_URGENCIES)[number];

export const PUSH_ANSWERS = {
  delivered: "delivered",
  /** 404 or 410: the subscription no longer exists and must be removed. */
  gone: "gone",
  /** Refused for good: another attempt would be refused the same way. */
  refused: "refused",
  throttled: "throttled",
  /** A network failure or a 5xx: worth retrying. */
  unavailable: "unavailable",
} as const;

export type PushAnswer =
  | { readonly kind: typeof PUSH_ANSWERS.delivered }
  | { readonly kind: typeof PUSH_ANSWERS.gone }
  | { readonly kind: typeof PUSH_ANSWERS.refused }
  | { readonly kind: typeof PUSH_ANSWERS.throttled; readonly retryAfterMs: number | undefined }
  | { readonly kind: typeof PUSH_ANSWERS.unavailable };

/** What the browser handed over when it subscribed; the keys are base64url. */
export interface PushTarget {
  readonly endpoint: string;
  readonly p256dh: string;
  readonly auth: string;
  readonly expirationTime: Date | null;
}

export interface PushRequest {
  /** Plain text the transport encrypts for the target. */
  readonly payload: string;
  readonly ttlSeconds: number;
  readonly urgency: PushUrgency;
  /** Replaces an undelivered message with the same topic; at most 32 base64url characters. */
  readonly topic: string;
}

/** Encrypts one message for one subscription and posts it to the push service. */
export interface PushTransport {
  /** Never throws for an answer from the push service or a network failure. */
  send(target: PushTarget, request: PushRequest): Promise<PushAnswer>;
}

/** The application server's VAPID identity (RFC 8292); rotating it voids every subscription. */
export interface VapidConfig {
  /** A `mailto:` or `https:` URL the push service can reach the sender at. */
  readonly subject: string;
  /** The uncompressed P-256 public key in base64url: the browser's applicationServerKey. */
  readonly publicKey: string;
  /** The private scalar `d` of the same key in base64url, as its JWK carries it. */
  readonly privateKey: string;
}
