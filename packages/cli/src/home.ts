import { randomBytes } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { z } from "zod";
import { parseEnv, settingsTemplate, updateEnv } from "./env-file";
import { CliError } from "./errors";

const APP = "khizana";
const PRIVATE_FILE = 0o600;
const PRIVATE_DIRECTORY = 0o700;
export const FILE_MARK = "# Written by khizana.";

const FILES = {
  install: "install.json",
  settings: "settings.env",
  database: "database.env",
  postgres: "postgres.env",
  migrate: "migrate.env",
  compose: "compose.yaml",
} as const;
const BACKUPS = "backups";

const installSchema = z.object({
  app: z.literal(APP),
  id: z.string().regex(/^[0-9a-f]{8}$/),
  version: z.string(),
  port: z.number().int().positive(),
  images: z.object({ api: z.string(), web: z.string(), local: z.boolean() }),
});
export type Install = z.infer<typeof installSchema>;
export type Images = Install["images"];

export interface Home {
  readonly directory: string;
  /** Null until setup has finished once here. */
  readonly install: Install | null;
}

export function newInstallId(): string {
  return randomBytes(4).toString("hex");
}

export function defaultDirectory(): string {
  return process.env.KHIZANA_HOME ?? join(homedir(), ".khizana");
}

function isLink(path: string): boolean {
  return lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() ?? false;
}

function readInstall(directory: string): Install | null {
  const path = join(directory, FILES.install);
  if (!existsSync(path)) return null;
  try {
    return installSchema.parse(JSON.parse(readFileSync(path, "utf8")));
  } catch {
    throw new CliError(`${path} is damaged. Restore it from a copy, or choose another --dir.`);
  }
}

/** Opens the folder without changing it, and refuses one that is not ours. */
export function openHome(directory: string): Home {
  const path = resolve(directory);
  if (isLink(path)) throw new CliError(`${path} is a link. Give the real folder with --dir.`);
  if (!existsSync(path)) return { directory: path, install: null };
  if (!lstatSync(path).isDirectory()) throw new CliError(`${path} is not a folder.`);
  const install = readInstall(path);
  if (install === null && readdirSync(path).length > 0) {
    throw new CliError(`${path} holds files Khizana did not write. Choose another --dir.`);
  }
  return { directory: path, install };
}

export function requireInstall(directory: string): Home & { readonly install: Install } {
  const home = openHome(directory);
  if (home.install === null) {
    throw new CliError(`Khizana is not set up in ${home.directory}. Run: khizana setup`);
  }
  return { ...home, install: home.install };
}

function read(home: Home, name: string): string | null {
  const path = join(home.directory, name);
  return existsSync(path) ? readFileSync(path, "utf8") : null;
}

function write(home: Home, name: string, text: string): void {
  const path = join(home.directory, name);
  if (isLink(path)) throw new CliError(`${path} is a link, so it was left alone.`);
  const existing = read(home, name);
  const isOurs = name === FILES.install || existing?.startsWith(FILE_MARK);
  if (existing !== null && !isOurs) {
    throw new CliError(`${path} was not written by Khizana, so it was left alone.`);
  }
  // A rename replaces the file in one step, so a stopped process never leaves half a file.
  const draft = `${path}.${randomBytes(4).toString("hex")}.new`;
  writeFileSync(draft, text, { mode: PRIVATE_FILE, flag: "wx" });
  renameSync(draft, path);
}

export function readSettings(home: Home): Record<string, string> {
  return parseEnv(read(home, FILES.settings) ?? "");
}

export function composePath(home: Home): string {
  return join(home.directory, FILES.compose);
}

export function settingsPath(home: Home): string {
  return join(home.directory, FILES.settings);
}

const DATABASE = "khizana";
const OWNER_ROLE = "khizana_owner";
const APP_ROLE = "khizana_app";

function databasePasswords(home: Home): { owner: string; app: string } {
  const saved = parseEnv(read(home, FILES.migrate) ?? "");
  const owner = parseEnv(read(home, FILES.postgres) ?? "").POSTGRES_PASSWORD;
  return {
    owner: owner ?? randomBytes(24).toString("hex"),
    app: saved.DATABASE_APP_ROLE_PASSWORD ?? randomBytes(24).toString("hex"),
  };
}

function databaseFiles(home: Home): Record<string, readonly string[]> {
  const { owner, app } = databasePasswords(home);
  const url = (role: string, password: string) =>
    `postgres://${role}:${password}@postgres:5432/${DATABASE}`;
  return {
    [FILES.postgres]: [
      `POSTGRES_USER=${OWNER_ROLE}`,
      `POSTGRES_PASSWORD=${owner}`,
      `POSTGRES_DB=${DATABASE}`,
    ],
    [FILES.migrate]: [
      `DATABASE_MIGRATION_URL=${url(OWNER_ROLE, owner)}`,
      `DATABASE_APP_ROLE_PASSWORD=${app}`,
    ],
    [FILES.database]: [`DATABASE_URL=${url(APP_ROLE, app)}`],
  };
}

export interface HomeContent {
  readonly install: Install;
  readonly settings: Record<string, string>;
  readonly compose: string;
}

export function saveHome(home: Home, content: HomeContent): Home & { readonly install: Install } {
  mkdirSync(home.directory, { recursive: true, mode: PRIVATE_DIRECTORY });
  write(home, FILES.install, `${JSON.stringify({ ...content.install }, null, 2)}\n`);
  const saved = read(home, FILES.settings);
  const template = `${FILE_MARK} Change a value, then run: khizana start\n\n${settingsTemplate()}`;
  write(home, FILES.settings, updateEnv(saved ?? template, content.settings));
  for (const [name, lines] of Object.entries(databaseFiles(home))) {
    write(home, name, `${FILE_MARK} Do not change it.\n${lines.join("\n")}\n`);
  }
  saveCompose(home, content.compose);
  return { directory: home.directory, install: content.install };
}

export function saveCompose(home: Home, compose: string): void {
  write(home, FILES.compose, compose);
}

export function backupsPath(home: Home): string {
  return join(home.directory, BACKUPS);
}

/** Deletes only what setup wrote. Returns false when other files keep the folder in place. */
export function deleteHome(home: Home & { readonly install: Install }): boolean {
  for (const name of Object.values(FILES)) rmSync(join(home.directory, name), { force: true });
  const backups = join(home.directory, BACKUPS);
  if (!isLink(backups)) rmSync(backups, { recursive: true, force: true });
  if (readdirSync(home.directory).length > 0) return false;
  rmdirSync(home.directory);
  return true;
}
