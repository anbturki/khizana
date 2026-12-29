import { blankAsUnset, loadEnv } from "@anbase/env";
import { JUDGE_MODEL_IDS, type JudgeModelId } from "@khizana/settings";
import {
  AI_JUDGE_LIMITS,
  HOST_ENV_KEYS,
  MAIL_PROVISIONER_KINDS,
  type MailProvisionerKind,
} from "@khizana/shared/host";
import { z } from "zod";
import { DOMAIN_NAME } from "../modules/email/application/domain-names";
import type { ProvisionedMailDomain } from "../modules/email/application/provisioned-domains";
import { domainOf } from "../modules/email/application/send-rules";
import { base64UrlBytes, isP256PublicKey } from "../modules/notify/core/push-keys";
import type { VapidConfig } from "../modules/notify/core/push-transport";
import { FIRST_PARTY_MINI_APP_IDS, type FirstPartyMiniAppId } from "./first-party-mini-apps";

const LIST_SEPARATOR = ",";
const EMAIL_APP_DAILY_BUDGET_DEFAULT = 200;
const SECRET_KEY_BYTES = 32;
// Cloudflare zone ids are 32 lowercase hex characters.
const CLOUDFLARE_ID = /^[0-9a-f]{32}$/;

export interface HostEnv {
  /** Unset is none, so an environment runs no app until it names one. */
  readonly miniApps: readonly FirstPartyMiniAppId[];
  /** Base64 of 32 random bytes; it encrypts page cursors. */
  readonly pageCursorKey: string;
  /** Base64 of 32 random bytes; it encrypts activity feed cursors. */
  readonly auditCursorKey: string;
  /** The web app's origin: every link the host sends or shows is a published path there. */
  readonly webAppUrl: string;
  /** Base64 of 32 random bytes; it signs the unsubscribe link in a notification email. */
  readonly notifyUnsubscribeKey: string;
  /** Unset leaves every member unreachable on Telegram. */
  readonly telegramBotToken: string | undefined;
  /** Unset, or without a bot token, leaves the Telegram webhook unmounted. */
  readonly telegramWebhookSecret: string | undefined;
  /** Unset leaves the structure check answering that it is unavailable. */
  readonly anthropicApiKey: string | undefined;
  /** Unset uses the adapter's default model. */
  readonly aiJudgeModel: JudgeModelId | undefined;
  readonly aiJudgeDailySpendCapMicroUsd: number;
  readonly aiJudgeGlobalDailySpendCapMicroUsd: number;
  /** The domains apps may claim, each for one workspace. Unset is none, so nothing is claimable. */
  readonly emailDomains: readonly ProvisionedMailDomain[];
  /** Recipients per day for all app mail together; sign-in mail is never counted against it. */
  readonly emailAppDailyBudget: number;
  /** The sign-in sender's domain, which no app may claim or provision. */
  readonly signInMailDomain: string | undefined;
  /** Unset leaves provisioning refused, so only the listed domains are claimable. */
  readonly mailProvisioner: MailProvisionerEnv | undefined;
  /** Names, with everything under them, that provisioning must never touch, such as other products' mail. */
  readonly mailReservedDomains: readonly string[];
  /** Unset, or any of its three settings unset, leaves push off and every member unreachable by it. */
  readonly push: VapidConfig | undefined;
}

export interface MailProvisionerEnv {
  readonly kind: MailProvisionerKind;
  readonly apiToken: string;
  readonly zoneId: string;
  /** The Worker that receives a provisioned domain's inbound mail. */
  readonly inboundWorkerName: string;
}

function splitList(value: string): readonly string[] {
  return value
    .split(LIST_SEPARATOR)
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "");
}

function decodesToKey(value: string): boolean {
  try {
    return atob(value).length === SECRET_KEY_BYTES;
  } catch {
    return false;
  }
}

function parseJson(value: string, ctx: z.RefinementCtx): unknown {
  try {
    return JSON.parse(value);
  } catch {
    ctx.addIssue({ code: "custom", message: "Not valid JSON." });
    return z.NEVER;
  }
}

const provisionedDomains = z
  .string()
  .transform(parseJson)
  .pipe(
    z.array(
      z.object({
        name: z.string().trim().toLowerCase().regex(DOMAIN_NAME),
        workspaceId: z.string().trim().min(1),
      }),
    ),
  )
  .refine(
    (domains) => new Set(domains.map((domain) => domain.name)).size === domains.length,
    "A domain is listed twice.",
  );

const base64Url = z.string().refine((value) => base64UrlBytes(value) !== null, "Not base64url.");

const vapidPrivateJwk = z
  .string()
  .transform(parseJson)
  .pipe(
    z.object({
      kty: z.literal("EC"),
      crv: z.literal("P-256"),
      x: base64Url,
      y: base64Url,
      d: base64Url,
    }),
  );

const vapidPublicKey = z
  .string()
  .trim()
  .refine(isP256PublicKey, "An uncompressed P-256 public key in base64url.");

// RFC 8292 section 2.1: a mailto: or https: URI the push service can reach the sender at.
const vapidSubject = z.url({ protocol: /^(mailto|https)$/ });

const secretKey = z.string().refine(decodesToKey, `Base64 of ${SECRET_KEY_BYTES} random bytes.`);

// setWebhook's secret_token: 1-256 of A-Z a-z 0-9 _ - (core.telegram.org/bots/api#setwebhook).
export const telegramWebhookSecret = z.string().regex(/^[A-Za-z0-9_-]{1,256}$/);

const hostEnvSchema = z.object({
  [HOST_ENV_KEYS.miniApps]: z
    .string()
    .default("")
    .transform(splitList)
    .pipe(z.array(z.enum(FIRST_PARTY_MINI_APP_IDS))),
  [HOST_ENV_KEYS.pageCursorKey]: secretKey,
  [HOST_ENV_KEYS.auditCursorKey]: secretKey,
  [HOST_ENV_KEYS.webAppUrl]: z.url(),
  [HOST_ENV_KEYS.notifyUnsubscribeKey]: secretKey,
  [HOST_ENV_KEYS.telegramBotToken]: blankAsUnset(z.string().trim().min(1)),
  [HOST_ENV_KEYS.telegramWebhookSecret]: blankAsUnset(telegramWebhookSecret),
  [HOST_ENV_KEYS.anthropicApiKey]: blankAsUnset(z.string().trim().min(1)),
  [HOST_ENV_KEYS.aiJudgeModel]: blankAsUnset(z.enum(JUDGE_MODEL_IDS)),
  [HOST_ENV_KEYS.aiJudgeDailySpendCapMicroUsd]: blankAsUnset(z.coerce.number().int().nonnegative()),
  [HOST_ENV_KEYS.aiJudgeGlobalDailySpendCapMicroUsd]: blankAsUnset(
    z.coerce.number().int().nonnegative(),
  ),
  [HOST_ENV_KEYS.emailDomains]: blankAsUnset(provisionedDomains),
  [HOST_ENV_KEYS.emailAppDailyBudget]: blankAsUnset(z.coerce.number().int().nonnegative()),
  [HOST_ENV_KEYS.emailFromAddress]: blankAsUnset(z.string().trim()),
  [HOST_ENV_KEYS.mailProvisionerKind]: blankAsUnset(z.enum(MAIL_PROVISIONER_KINDS)),
  [HOST_ENV_KEYS.cloudflareMailApiToken]: blankAsUnset(z.string().trim().min(1)),
  [HOST_ENV_KEYS.cloudflareMailZoneId]: blankAsUnset(z.string().trim().regex(CLOUDFLARE_ID)),
  [HOST_ENV_KEYS.mailInboundWorkerName]: blankAsUnset(z.string().trim().min(1)),
  [HOST_ENV_KEYS.mailReservedDomains]: z
    .string()
    .default("")
    .transform(splitList)
    .pipe(z.array(z.string().toLowerCase().regex(DOMAIN_NAME))),
  [HOST_ENV_KEYS.vapidPublicKey]: blankAsUnset(vapidPublicKey),
  [HOST_ENV_KEYS.vapidPrivateJwk]: blankAsUnset(vapidPrivateJwk),
  [HOST_ENV_KEYS.vapidSubject]: blankAsUnset(vapidSubject),
});

type ParsedHostEnv = z.infer<typeof hostEnvSchema>;

const PROVISIONER_SETTINGS = [
  HOST_ENV_KEYS.cloudflareMailApiToken,
  HOST_ENV_KEYS.cloudflareMailZoneId,
  HOST_ENV_KEYS.mailInboundWorkerName,
] as const;

/** A provisioner kind needs every setting, and a setting is never left without the kind. */
function checkProvisioner(env: ParsedHostEnv, ctx: z.RefinementCtx): void {
  const kindSet = env[HOST_ENV_KEYS.mailProvisionerKind] !== undefined;
  for (const key of PROVISIONER_SETTINGS) {
    const settingSet = env[key] !== undefined;
    if (kindSet === settingSet) continue;
    const message = kindSet
      ? `Required when ${HOST_ENV_KEYS.mailProvisionerKind} is set.`
      : `Set only together with ${HOST_ENV_KEYS.mailProvisionerKind}.`;
    ctx.addIssue({ code: "custom", path: [key], message });
  }
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((byte, index) => byte === b[index]);
}

/** The public key is the point 0x04 || x || y; a pair that does not match signs nothing a service accepts. */
function checkVapidPair(env: ParsedHostEnv, ctx: z.RefinementCtx): void {
  const publicKey = env[HOST_ENV_KEYS.vapidPublicKey];
  const jwk = env[HOST_ENV_KEYS.vapidPrivateJwk];
  if (publicKey === undefined || jwk === undefined) return;
  const point = base64UrlBytes(publicKey);
  const x = base64UrlBytes(jwk.x);
  const y = base64UrlBytes(jwk.y);
  if (point === null || x === null || y === null) return;
  if (sameBytes(point.subarray(1), new Uint8Array([...x, ...y]))) return;
  ctx.addIssue({
    code: "custom",
    path: [HOST_ENV_KEYS.vapidPrivateJwk],
    message: `Must be the private half of ${HOST_ENV_KEYS.vapidPublicKey}.`,
  });
}

/** The sign-in sender's domain is never an app's: app mail would pass as sign-in mail. */
const hostEnvChecked = hostEnvSchema.superRefine((env, ctx) => {
  checkProvisioner(env, ctx);
  checkVapidPair(env, ctx);
  const fromAddress = env[HOST_ENV_KEYS.emailFromAddress];
  if (fromAddress === undefined) return;
  const signInDomain = domainOf(fromAddress);
  const domains = env[HOST_ENV_KEYS.emailDomains] ?? [];
  if (domains.some((domain) => domain.name === signInDomain)) {
    ctx.addIssue({
      code: "custom",
      path: [HOST_ENV_KEYS.emailDomains],
      message: `Must not list the domain of ${HOST_ENV_KEYS.emailFromAddress}.`,
    });
  }
});

function provisionerOf(parsed: ParsedHostEnv): MailProvisionerEnv | undefined {
  const kind = parsed[HOST_ENV_KEYS.mailProvisionerKind];
  const apiToken = parsed[HOST_ENV_KEYS.cloudflareMailApiToken];
  const zoneId = parsed[HOST_ENV_KEYS.cloudflareMailZoneId];
  const inboundWorkerName = parsed[HOST_ENV_KEYS.mailInboundWorkerName];
  if (kind === undefined || apiToken === undefined || zoneId === undefined) return undefined;
  if (inboundWorkerName === undefined) return undefined;
  return { kind, apiToken, zoneId, inboundWorkerName };
}

function vapidOf(parsed: ParsedHostEnv): VapidConfig | undefined {
  const publicKey = parsed[HOST_ENV_KEYS.vapidPublicKey];
  const jwk = parsed[HOST_ENV_KEYS.vapidPrivateJwk];
  const subject = parsed[HOST_ENV_KEYS.vapidSubject];
  if (publicKey === undefined || jwk === undefined || subject === undefined) return undefined;
  return { publicKey, privateKey: jwk.d, subject };
}

function signInDomainOf(parsed: ParsedHostEnv): string | undefined {
  const fromAddress = parsed[HOST_ENV_KEYS.emailFromAddress];
  return fromAddress === undefined ? undefined : domainOf(fromAddress);
}

/** Throws a ConfigError naming the bad keys, never their values. */
export function loadHostEnv(env: Record<string, string | undefined>): HostEnv {
  const parsed = loadEnv(hostEnvChecked, env);
  return {
    miniApps: parsed[HOST_ENV_KEYS.miniApps],
    pageCursorKey: parsed[HOST_ENV_KEYS.pageCursorKey],
    auditCursorKey: parsed[HOST_ENV_KEYS.auditCursorKey],
    webAppUrl: parsed[HOST_ENV_KEYS.webAppUrl],
    notifyUnsubscribeKey: parsed[HOST_ENV_KEYS.notifyUnsubscribeKey],
    telegramBotToken: parsed[HOST_ENV_KEYS.telegramBotToken],
    telegramWebhookSecret: parsed[HOST_ENV_KEYS.telegramWebhookSecret],
    anthropicApiKey: parsed[HOST_ENV_KEYS.anthropicApiKey],
    aiJudgeModel: parsed[HOST_ENV_KEYS.aiJudgeModel],
    aiJudgeDailySpendCapMicroUsd:
      parsed[HOST_ENV_KEYS.aiJudgeDailySpendCapMicroUsd] ?? AI_JUDGE_LIMITS.dailySpendCapMicroUsd,
    aiJudgeGlobalDailySpendCapMicroUsd:
      parsed[HOST_ENV_KEYS.aiJudgeGlobalDailySpendCapMicroUsd] ??
      AI_JUDGE_LIMITS.globalDailySpendCapMicroUsd,
    emailDomains: parsed[HOST_ENV_KEYS.emailDomains] ?? [],
    emailAppDailyBudget:
      parsed[HOST_ENV_KEYS.emailAppDailyBudget] ?? EMAIL_APP_DAILY_BUDGET_DEFAULT,
    signInMailDomain: signInDomainOf(parsed),
    mailProvisioner: provisionerOf(parsed),
    mailReservedDomains: parsed[HOST_ENV_KEYS.mailReservedDomains],
    push: vapidOf(parsed),
  };
}
