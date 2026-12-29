import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { chmod } from "node:fs/promises";
import { join } from "node:path";
import { SETTING_NAMES, settingOf } from "../packages/settings/src";

const ROOT = join(import.meta.dir, "..");
const ENV = join(ROOT, ".env");
const APP_PASSWORD = randomBytes(24).toString("hex");

const DEVELOPMENT: Record<string, string> = {
  WEB_APP_URL: "http://localhost:3960",
  PORT: "3961",
  API_INTERNAL_URL: "http://localhost:3961",
  SIGN_UP_POLICY: "open",
  EMAIL_PROVIDER: "mailpit",
  EMAIL_FROM_ADDRESS: "khizana@localhost.test",
  MAILPIT_URL: "http://localhost:3967",
  HOST_MINI_APPS: "work,gym,mailbox,client-call-practice",
  DATABASE_URL: `postgres://khizana_app:${APP_PASSWORD}@localhost:3962/app`,
  DATABASE_APP_ROLE_PASSWORD: APP_PASSWORD,
  DATABASE_MIGRATION_URL: "postgres://postgres:postgres@localhost:3962/app",
};

function keys(): Record<string, string> {
  const generated = SETTING_NAMES.filter((name) => settingOf(name).generated === "base64-key");
  return Object.fromEntries(generated.map((name) => [name, randomBytes(32).toString("base64")]));
}

async function writeEnv(): Promise<void> {
  if (existsSync(ENV)) {
    process.stdout.write(".env is there already, so it was left alone.\n");
    return;
  }
  const values = { ...DEVELOPMENT, ...keys() };
  let text = await Bun.file(join(ROOT, ".env.example")).text();
  for (const [name, value] of Object.entries(values)) {
    const line = `${name}=${value}`;
    const pattern = new RegExp(`^${name}=.*$`, "m");
    text = pattern.test(text) ? text.replace(pattern, () => line) : `${text}\n${line}\n`;
  }
  await Bun.write(ENV, text);
  await chmod(ENV, 0o600);
  process.stdout.write(".env is ready.\n");
}

async function run(...command: string[]): Promise<void> {
  const child = Bun.spawn(command, { cwd: ROOT, stdout: "inherit", stderr: "inherit" });
  const code = await child.exited;
  if (code !== 0) process.exit(code);
}

await writeEnv();
await run("docker", "compose", "up", "--detach", "--wait");
await run("bun", "run", "--filter", "@khizana/db", "db:migrate");
process.stdout.write(
  "Run: bun run dev\nOpen http://localhost:3960. Mail arrives at http://localhost:3967.\n",
);
