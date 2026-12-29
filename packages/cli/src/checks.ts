import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type BackupTarget, splitList } from "@khizana/settings";
import { docker } from "./docker";
import { CliError } from "./errors";
import type { Values } from "./prompts";

export const CHECKS = ["smtp", "storage", "google", "telegram", "anthropic", "backup-s3"] as const;
export type Check = (typeof CHECKS)[number];

interface CheckInfo {
  readonly label: string;
  readonly settings: readonly string[];
  readonly applies: (values: Values) => boolean;
}

const has = (name: string) => (values: Values) => (values[name] ?? "") !== "";
const backsUpTo = (target: BackupTarget) => (values: Values) =>
  splitList(values.BACKUP_TARGETS ?? "").includes(target);

export const CHECK_INFO: Record<Check, CheckInfo> = {
  smtp: {
    label: "Mail server, with a test message to you",
    settings: [
      "SMTP_HOST",
      "SMTP_PORT",
      "SMTP_SECURITY",
      "SMTP_USER",
      "SMTP_PASSWORD",
      "EMAIL_FROM_ADDRESS",
    ],
    applies: (values) => values.EMAIL_PROVIDER === "smtp",
  },
  storage: {
    label: "S3 bucket",
    settings: ["S3_ENDPOINT", "S3_BUCKET", "S3_REGION", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"],
    applies: (values) => values.STORAGE_PROVIDER === "s3",
  },
  google: {
    label: "Google sign-in",
    settings: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
    applies: has("GOOGLE_CLIENT_ID"),
  },
  telegram: {
    label: "Telegram bot",
    settings: ["TELEGRAM_BOT_TOKEN"],
    applies: has("TELEGRAM_BOT_TOKEN"),
  },
  anthropic: {
    label: "Claude API key",
    settings: ["ANTHROPIC_API_KEY", "AI_JUDGE_ANTHROPIC_MODEL"],
    applies: has("ANTHROPIC_API_KEY"),
  },
  "backup-s3": {
    label: "S3 bucket for daily exports",
    settings: [
      "BACKUP_S3_ENDPOINT",
      "BACKUP_S3_BUCKET",
      "BACKUP_S3_REGION",
      "BACKUP_S3_ACCESS_KEY_ID",
      "BACKUP_S3_SECRET_ACCESS_KEY",
    ],
    applies: backsUpTo("s3"),
  },
};

const CHECK_SCRIPT = "dist/apps/backend/src/scripts/check-connection.js";

/** Tries the settings for real, from inside the image, and returns what went wrong or null. */
export async function runCheck(
  image: string,
  check: Check,
  values: Values,
): Promise<string | null> {
  const folder = mkdtempSync(join(tmpdir(), "khizana-check-"));
  const removeFolder = () => rmSync(folder, { recursive: true, force: true });
  process.once("exit", removeFolder);
  try {
    const file = join(folder, "check.env");
    const lines = Object.entries(values).map(([name, value]) => `${name}=${value}`);
    writeFileSync(file, `${lines.join("\n")}\n`, { mode: 0o600 });
    const host = ["--add-host", "host.docker.internal:host-gateway"];
    const args = ["run", "--rm", "--env-file", file, ...host, image, "bun", CHECK_SCRIPT, check];
    const { code, stderr } = await docker(args);
    if (code === 0) return null;
    return stderr.trim().split("\n").at(-1) ?? "It could not be checked.";
  } finally {
    removeFolder();
    process.off("exit", removeFolder);
  }
}

export async function requireChecks(image: string, values: Values): Promise<readonly string[]> {
  const passed: string[] = [];
  for (const check of CHECKS) {
    const { label, settings, applies } = CHECK_INFO[check];
    if (!applies(values)) continue;
    const problem = await runCheck(image, check, values);
    if (problem !== null) {
      throw new CliError(`${label}: ${problem} Check ${settings.join(", ")}. Nothing was changed.`);
    }
    passed.push(label);
  }
  return passed;
}
