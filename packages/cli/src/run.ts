import * as clack from "@clack/prompts";
import { checkSettings, withDefaults } from "@khizana/settings";
import { composeFile } from "./compose-file";
import { compose, lastLines } from "./docker";
import { CliError } from "./errors";
import { type Home, type Install, readSettings, saveCompose, settingsPath } from "./home";
import type { Values } from "./prompts";

export type InstalledHome = Home & { readonly install: Install };

const SIGN_IN_SCRIPT = "dist/apps/backend/src/scripts/sign-in-link.js";
const WEBHOOK_SCRIPT = "dist/apps/backend/src/scripts/telegram-set-webhook.js";

// The database address is made by setup and never asked for.
const MADE_BY_SETUP: readonly string[] = ["DATABASE_URL"];

export function localUrl(port: number): string {
  return `http://localhost:${port}`;
}

export function webAppUrl(values: Values, port: number): string {
  return values.WEB_APP_URL || localUrl(port);
}

export function requireValid(values: Values, where: string): void {
  const problems = checkSettings(withDefaults(values)).filter(
    ({ name }) => !MADE_BY_SETUP.includes(name),
  );
  if (problems.length === 0) return;
  const lines = problems.map(({ name, message }) => `  ${name}: ${message}`);
  throw new CliError(`${where}\n${lines.join("\n")}`);
}

interface Progress {
  readonly done: (message: string) => void;
  readonly failed: (message: string) => void;
}

/** A spinner at a terminal, and plain lines in a log file, where a spinner is noise. */
export function progress(message: string): Progress {
  if (!process.stdout.isTTY) {
    clack.log.step(message);
    return { done: clack.log.success, failed: clack.log.error };
  }
  const spinner = clack.spinner();
  spinner.start(message);
  return {
    done: (text) => spinner.stop(text),
    failed: (text) => spinner.error(text),
  };
}

export async function withProgress<T>(message: string, done: string, work: () => Promise<T>) {
  const shown = progress(message);
  try {
    const result = await work();
    shown.done(done);
    return result;
  } catch (error) {
    shown.failed("Did not finish");
    throw error;
  }
}

/** Starts, or restarts with changed settings, and returns once every part answers. */
export async function bringUp(home: InstalledHome): Promise<void> {
  const settings = readSettings(home);
  requireValid(settings, `${settingsPath(home)} needs a change:`);
  saveCompose(home, composeFile(home.install, webAppUrl(settings, home.install.port)));
  const result = await compose(home, ["up", "--detach", "--wait", "--remove-orphans"]);
  if (result.code === 0) return;
  const logs = await compose(home, ["logs", "--no-color", "--tail", "15", "migrate", "api", "web"]);
  throw new CliError(
    `Khizana did not start.\n${lastLines(result.stderr)}\n\n${lastLines(logs.stdout)}`,
  );
}

export async function signInLink(home: InstalledHome, email?: string): Promise<string> {
  const person = email === undefined ? [] : ["--email", email];
  const result = await compose(home, ["exec", "-T", "api", "bun", SIGN_IN_SCRIPT, ...person]);
  if (result.code !== 0) throw new CliError(lastLines(result.stderr));
  return result.stdout.trim();
}

/** Tells Telegram where to send messages. Telegram only accepts an https address. */
export async function connectTelegram(home: InstalledHome): Promise<boolean> {
  const settings = readSettings(home);
  const isReachable = settings.WEB_APP_URL?.startsWith("https://") ?? false;
  if (!settings.TELEGRAM_BOT_TOKEN || !isReachable) return false;
  return (await compose(home, ["exec", "-T", "api", "bun", WEBHOOK_SCRIPT])).code === 0;
}
