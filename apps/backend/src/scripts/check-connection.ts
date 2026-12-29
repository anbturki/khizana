import type { WritableObjectStore } from "@anbase/storage";
import { DEFAULT_JUDGE_MODEL, withDefaults } from "@khizana/settings";
import nodemailer from "nodemailer";
import { smtpTransportOptions } from "../modules/outbound-mail/adapters/smtp";

export const CONNECTION_CHECKS = [
  "smtp",
  "storage",
  "google",
  "telegram",
  "anthropic",
  "backup-s3",
] as const;
type ConnectionCheck = (typeof CONNECTION_CHECKS)[number];

const TIMEOUT_MS = 15_000;
const FAILED = 1;
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_WRONG_CLIENT = "invalid_client";
const TELEGRAM_API = "https://api.telegram.org";
const ANTHROPIC_MODELS_URL = "https://api.anthropic.com/v1/models";
const ANTHROPIC_VERSION = "2023-06-01";
const NOT_FOUND = 404;

const env = withDefaults(process.env);

function setting(name: string): string {
  return env[name] ?? "";
}

function call(url: string, init: RequestInit = {}): Promise<Response> {
  return fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
}

// nodemailer's codes for a connection that never became an SMTP conversation.
const UNREACHABLE = new Set(["ESOCKET", "ECONNECTION", "ETIMEDOUT", "EDNS", "ETLS"]);
const UNTRUSTED_CERTIFICATE = /certificate|altnames/i;

async function checkSmtp(): Promise<void> {
  const { smtpConfigFromEnv } = await import("../lib/smtp-settings");
  const transport = nodemailer.createTransport(smtpTransportOptions(smtpConfigFromEnv(env)));
  try {
    await transport.verify();
    // Only a real message shows whether the server accepts the sender address.
    if (setting("OWNER_EMAIL") !== "") {
      await transport.sendMail({
        from: setting("EMAIL_FROM_ADDRESS"),
        to: setting("OWNER_EMAIL"),
        subject: "Khizana can send email",
        text: "This is the test message from khizana setup. There is nothing to do.",
      });
    }
  } catch (error) {
    const { code, responseCode, message } = error as Error & {
      code?: string;
      responseCode?: number;
    };
    if (code === "EENVELOPE" || code === "EMESSAGE") {
      throw new Error("The mail server refused a message from EMAIL_FROM_ADDRESS to OWNER_EMAIL.");
    }
    if (code === "EAUTH") throw new Error("The mail server refused the user name or password.");
    if (UNTRUSTED_CERTIFICATE.test(message)) {
      throw new Error("The mail server's certificate is not trusted for this address.");
    }
    if (UNREACHABLE.has(code ?? "")) {
      throw new Error("No mail server answered at this address, port and encryption.");
    }
    throw new Error(`The mail server did not answer as expected (${responseCode ?? code}).`);
  } finally {
    transport.close();
  }
}

const STORAGE_REFUSALS: Record<string, string> = {
  AuthorizationHeaderMalformed: "The region is not the bucket's region.",
  SignatureDoesNotMatch: "The secret access key is wrong.",
  InvalidAccessKeyId: "The access key id is not known there.",
  Unauthorized: "The access key id is not known there.",
  NoSuchBucket: "There is no bucket with that name.",
  AccessDenied: "The key may not read, write and delete files in this bucket.",
};

async function checkStorage(): Promise<void> {
  const { fileStoreFromEnv } = await import("../lib/storage-settings");
  await tryStore(fileStoreFromEnv(env));
}

async function checkBackupBucket(): Promise<void> {
  const { s3StoreFromEnv } = await import("../lib/storage-settings");
  const { BACKUP_S3_KEYS } = await import("../lib/backup-storage");
  await tryStore(s3StoreFromEnv(BACKUP_S3_KEYS, env));
}

async function tryStore(store: WritableObjectStore): Promise<void> {
  const key = `khizana-setup-check/${crypto.randomUUID()}`;
  try {
    await store.put(key, new TextEncoder().encode("ok"), "text/plain");
    await store.remove(key);
  } catch (error) {
    const { code } = error as { code?: string };
    const reason = STORAGE_REFUSALS[code ?? ""];
    throw new Error(reason ?? `The bucket did not accept a test file (${code ?? "no reason"}).`);
  }
}

// A made-up code is always refused; which refusal comes back says whether the client is real.
async function checkGoogle(): Promise<void> {
  const response = await call(GOOGLE_TOKEN_URL, {
    method: "POST",
    body: new URLSearchParams({
      client_id: setting("GOOGLE_CLIENT_ID"),
      client_secret: setting("GOOGLE_CLIENT_SECRET"),
      code: "khizana-setup-check",
      grant_type: "authorization_code",
      redirect_uri: new URL("/auth/callback/google", setting("WEB_APP_URL")).toString(),
    }),
  });
  const body = (await response.json()) as { error?: string };
  if (body.error === GOOGLE_WRONG_CLIENT) throw new Error("Google does not know this client.");
}

async function checkTelegram(): Promise<void> {
  const response = await call(`${TELEGRAM_API}/bot${setting("TELEGRAM_BOT_TOKEN")}/getMe`);
  if (!response.ok) throw new Error(`Telegram refused the bot token (${response.status}).`);
}

async function checkAnthropic(): Promise<void> {
  const headers = {
    "x-api-key": setting("ANTHROPIC_API_KEY"),
    "anthropic-version": ANTHROPIC_VERSION,
  };
  const model = setting("AI_JUDGE_ANTHROPIC_MODEL") || DEFAULT_JUDGE_MODEL;
  const response = await call(`${ANTHROPIC_MODELS_URL}/${model}`, { headers });
  if (response.status === NOT_FOUND) throw new Error(`This key may not use ${model}.`);
  if (!response.ok) throw new Error(`The Claude API refused the key (${response.status}).`);
}

const CHECKS: Record<ConnectionCheck, () => Promise<void>> = {
  smtp: checkSmtp,
  storage: checkStorage,
  google: checkGoogle,
  telegram: checkTelegram,
  anthropic: checkAnthropic,
  "backup-s3": checkBackupBucket,
};

function isCheck(name: string | undefined): name is ConnectionCheck {
  return CONNECTION_CHECKS.some((check) => check === name);
}

// A network error can quote the address it called, which for Telegram holds the token.
function reasonOf(error: unknown): string {
  if (!(error instanceof Error)) return "It could not be checked.";
  const network = error.name === "TimeoutError" || "code" in error;
  return network ? "It could not be reached from this computer." : error.message;
}

const name = process.argv[2];
if (!isCheck(name)) throw new Error(`Name a check: ${CONNECTION_CHECKS.join(", ")}.`);
try {
  await CHECKS[name]();
} catch (error) {
  process.stderr.write(`${reasonOf(error)}\n`);
  process.exit(FAILED);
}
process.exit(0);
