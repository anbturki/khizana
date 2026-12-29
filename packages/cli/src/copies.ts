import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { SETTING_NAMES, STORAGE_PROVIDERS, settingOf, withDefaults } from "@khizana/settings";
import { z } from "zod";
import { compose, lastLines } from "./docker";
import { parseEnv, updateEnv } from "./env-file";
import { CliError } from "./errors";
import { backupsPath, readSettings } from "./home";
import type { InstalledHome } from "./run";

const APP = "khizana";
const FORMAT = 1;
const PRIVATE_FILE = 0o600;
const PRIVATE_DIRECTORY = 0o700;

const FILES = {
  info: "backup.json",
  database: "database.sql",
  files: "files.tar",
  settings: "settings.env",
} as const;

export const COPY_KINDS = {
  backup: "khizana",
  beforeUpgrade: "before-upgrade",
  beforeRestore: "before-restore",
} as const;
export type CopyKind = (typeof COPY_KINDS)[keyof typeof COPY_KINDS];
const BACKUP_NAME = /^khizana-\d{4}-\d{2}-\d{2}T[\d-]+Z$/;

const infoSchema = z.object({
  app: z.literal(APP),
  format: z.literal(FORMAT),
  installId: z.string(),
  version: z.string(),
  createdAt: z.string(),
  /** How many migrations the database had, so an older Khizana never opens a newer one. */
  migrations: z.number().int().nonnegative(),
  storage: z.enum(STORAGE_PROVIDERS),
  hasFiles: z.boolean(),
});
export type CopyInfo = z.infer<typeof infoSchema>;

export interface Copy {
  readonly directory: string;
  readonly info: CopyInfo;
}

// What the data cannot be read without, and whose data it is. Everything else belongs to the
// computer it runs on.
const COPIED_SETTINGS = [
  "OWNER_EMAIL",
  "HOST_MINI_APPS",
  "VAPID_PUBLIC_KEY",
  "VAPID_PRIVATE_JWK",
  "VAPID_SUBJECT",
  ...SETTING_NAMES.filter((name) => {
    const { generated, group } = settingOf(name);
    return generated !== undefined && group !== "database";
  }),
] as const;

const DUMP = 'pg_dump --clean --if-exists -U "$POSTGRES_USER" "$POSTGRES_DB"';
const COUNT_MIGRATIONS =
  'psql -tA -U "$POSTGRES_USER" "$POSTGRES_DB" -c "select count(*) from drizzle.__drizzle_migrations"';
const PACK_FILES = "tar -cf - -C /data/files .";

const STAGED_DATABASE = "khizana_restore";
const REPLACED_DATABASE = "khizana_replaced";
const STAGE_DATABASE = `dropdb --if-exists --force -U "$POSTGRES_USER" ${STAGED_DATABASE} &&
  createdb -U "$POSTGRES_USER" ${STAGED_DATABASE} &&
  psql -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" ${STAGED_DATABASE} >/dev/null`;
const SWAP_DATABASE = `dropdb --if-exists --force -U "$POSTGRES_USER" ${REPLACED_DATABASE} &&
  psql -q -v ON_ERROR_STOP=1 --single-transaction -U "$POSTGRES_USER" postgres \\
    -c "alter database \\"$POSTGRES_DB\\" rename to ${REPLACED_DATABASE}" \\
    -c "alter database ${STAGED_DATABASE} rename to \\"$POSTGRES_DB\\"" &&
  dropdb --force -U "$POSTGRES_USER" ${REPLACED_DATABASE}`;

const STAGE_FILES = `cd /data/files && rm -rf .restore && mkdir .restore && tar -xf - -C .restore`;
const SWAP_FILES = `cd /data/files &&
  find . -mindepth 1 -maxdepth 1 ! -name .restore -exec rm -rf {} + &&
  find .restore -mindepth 1 -maxdepth 1 -exec mv {} . \\; &&
  rmdir .restore`;

const UNSTAGE_DATABASE = `dropdb --if-exists --force -U "$POSTGRES_USER" ${STAGED_DATABASE}`;
const UNSTAGE_FILES = "rm -rf /data/files/.restore";

interface Streams {
  readonly inputFile?: string;
  readonly outputFile?: string;
}

async function run(home: InstalledHome, args: readonly string[], streams: Streams = {}) {
  const result = await compose(home, args, streams);
  if (result.code !== 0) throw new CliError(lastLines(result.stderr));
  return result.stdout.trim();
}

function inDatabase(home: InstalledHome, script: string, streams?: Streams): Promise<string> {
  return run(home, ["exec", "-T", "postgres", "sh", "-c", script], streams);
}

/** A container of its own, so it works while the app is stopped. */
function withFiles(home: InstalledHome, script: string, streams?: Streams): Promise<string> {
  return run(home, ["run", "--rm", "--no-deps", "-T", "api", "sh", "-c", script], streams);
}

async function startDatabase(home: InstalledHome): Promise<void> {
  await run(home, ["up", "--detach", "--wait", "postgres"]);
}

async function countMigrations(home: InstalledHome): Promise<number> {
  return Number(await inDatabase(home, COUNT_MIGRATIONS));
}

function storageOf(home: InstalledHome): CopyInfo["storage"] {
  return z.enum(STORAGE_PROVIDERS).parse(withDefaults(readSettings(home)).STORAGE_PROVIDER);
}

function writePrivate(path: string, text: string): void {
  writeFileSync(path, text, { mode: PRIVATE_FILE, flag: "wx" });
}

function copiedSettings(home: InstalledHome): string {
  const saved = readSettings(home);
  const values = Object.fromEntries(COPIED_SETTINGS.map((name) => [name, saved[name] ?? ""]));
  return updateEnv("# Holds the keys to this backup. Keep it private.", values);
}

interface CopyOptions {
  readonly kind: CopyKind;
  readonly withFiles: boolean;
  /** The folder to put it in; the install's own backups folder when absent. */
  readonly out?: string;
}

/** Writes a copy a restore can read. A copy that fails half way is removed. */
export async function createCopy(home: InstalledHome, options: CopyOptions): Promise<Copy> {
  await startDatabase(home);
  const createdAt = new Date().toISOString();
  const parent = options.out === undefined ? backupsPath(home) : resolve(options.out);
  mkdirSync(parent, { recursive: true, mode: PRIVATE_DIRECTORY });
  const directory = join(parent, `${options.kind}-${createdAt.replace(/[:.]/g, "-")}`);
  mkdirSync(directory, { mode: PRIVATE_DIRECTORY });
  try {
    const storage = storageOf(home);
    const hasFiles = options.withFiles && storage === "local";
    const migrations = await countMigrations(home);
    await inDatabase(home, DUMP, { outputFile: join(directory, FILES.database) });
    if (hasFiles) await withFiles(home, PACK_FILES, { outputFile: join(directory, FILES.files) });
    writePrivate(join(directory, FILES.settings), copiedSettings(home));
    const info: CopyInfo = {
      app: APP,
      format: FORMAT,
      installId: home.install.id,
      version: home.install.version,
      createdAt,
      migrations,
      storage,
      hasFiles,
    };
    // Last, so a folder without it is never taken for a finished copy.
    writePrivate(join(directory, FILES.info), `${JSON.stringify(info, null, 2)}\n`);
    return { directory, info };
  } catch (error) {
    rmSync(directory, { recursive: true, force: true });
    throw error;
  }
}

function infoOf(directory: string): CopyInfo | null {
  const path = join(directory, FILES.info);
  if (!existsSync(path)) return null;
  try {
    return infoSchema.parse(JSON.parse(readFileSync(path, "utf8")));
  } catch {
    return null;
  }
}

export function openCopy(folder: string): Copy {
  const directory = resolve(folder);
  const info = infoOf(directory);
  if (info === null) throw new CliError(`${directory} is not a finished Khizana backup.`);
  const needed = [FILES.database, FILES.settings, ...(info.hasFiles ? [FILES.files] : [])];
  const lost = needed.filter((name) => !existsSync(join(directory, name)));
  if (lost.length > 0) throw new CliError(`${directory} has lost ${lost.join(", ")}.`);
  return { directory, info };
}

/** Deletes this install's oldest backups beside `latest`, and nothing it did not make. */
export function keepNewest(home: InstalledHome, latest: Copy, count: number): number {
  const parent = join(latest.directory, "..");
  const own = readdirSync(parent, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && BACKUP_NAME.test(entry.name))
    .map((entry) => join(parent, entry.name))
    .filter((directory) => infoOf(directory)?.installId === home.install.id)
    .sort();
  const expired = own.slice(0, Math.max(0, own.length - count));
  for (const directory of expired) rmSync(directory, { recursive: true, force: true });
  return expired.length;
}

export async function requireRestorable(home: InstalledHome, { info }: Copy): Promise<void> {
  if (info.storage !== storageOf(home)) {
    const place = info.storage === "s3" ? "an S3 bucket" : "this computer";
    throw new CliError(
      `This backup's files are kept in ${place}. Run khizana setup and choose the same place first.`,
    );
  }
  await startDatabase(home);
  if (info.migrations > (await countMigrations(home))) {
    throw new CliError(
      `This backup was made by Khizana ${info.version}, which is newer. Upgrade first.`,
    );
  }
}

/** Loads the copy beside the present data. Nothing in use changes. */
export async function stageCopy(home: InstalledHome, copy: Copy): Promise<void> {
  await inDatabase(home, STAGE_DATABASE, { inputFile: join(copy.directory, FILES.database) });
  if (!copy.info.hasFiles) return;
  await withFiles(home, STAGE_FILES, { inputFile: join(copy.directory, FILES.files) });
}

/** Removes what a failed `stageCopy` left behind. */
export async function unstageCopy(home: InstalledHome): Promise<void> {
  await inDatabase(home, UNSTAGE_DATABASE);
  await withFiles(home, UNSTAGE_FILES);
}

/** Puts the staged copy in place and returns the settings that belong to it. */
export async function swapIn(home: InstalledHome, copy: Copy): Promise<Record<string, string>> {
  const settings = parseEnv(readFileSync(join(copy.directory, FILES.settings), "utf8"));
  await inDatabase(home, SWAP_DATABASE);
  if (copy.info.hasFiles) await withFiles(home, SWAP_FILES);
  return Object.fromEntries(COPIED_SETTINGS.map((name) => [name, settings[name] ?? ""]));
}
