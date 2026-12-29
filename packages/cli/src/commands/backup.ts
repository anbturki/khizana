import * as clack from "@clack/prompts";
import { composeFile } from "../compose-file";
import {
  COPY_KINDS,
  type Copy,
  createCopy,
  keepNewest,
  openCopy,
  requireRestorable,
  stageCopy,
  swapIn,
  unstageCopy,
} from "../copies";
import { compose, lastLines, requireDocker } from "../docker";
import { Cancelled, CliError } from "../errors";
import { readSettings, requireInstall, saveHome } from "../home";
import { confirm } from "../prompts";
import { bringUp, connectTelegram, type InstalledHome, webAppUrl, withProgress } from "../run";

export interface BackupOptions {
  readonly directory: string;
  readonly out?: string;
  readonly keep?: string;
}

function keepOf(text: string | undefined): number | null {
  if (text === undefined) return null;
  const count = Number(text);
  if (Number.isInteger(count) && count > 0) return count;
  throw new CliError("--keep must be a whole number, 1 or more.");
}

export async function backup(options: BackupOptions): Promise<void> {
  const keep = keepOf(options.keep);
  const home = requireInstall(options.directory);
  await requireDocker();
  const copy = await withProgress("Backing up", "Backed up", () =>
    createCopy(home, { kind: COPY_KINDS.backup, withFiles: true, out: options.out }),
  );
  clack.log.success(`Backup: ${copy.directory}`);
  clack.log.info("It holds your data and the keys that open it. Keep it private.");
  if (!copy.info.hasFiles) clack.log.warn("Uploaded files are in your S3 bucket, not in here.");
  if (keep === null) return;
  const deleted = keepNewest(home, copy, keep);
  if (deleted > 0) clack.log.info(`Older backups deleted: ${deleted}`);
}

export interface RestoreOptions {
  readonly directory: string;
  readonly from: string | undefined;
  readonly yes: boolean;
}

async function requireConsent(yes: boolean): Promise<void> {
  if (yes) return;
  if (!process.stdin.isTTY) throw new CliError("Add --yes to restore without being asked.");
  if (!(await confirm("Replace everything in this Khizana?", false))) throw new Cancelled();
}

async function stopApp(home: InstalledHome): Promise<void> {
  const stopped = await compose(home, ["stop", "web", "api"]);
  if (stopped.code !== 0) throw new CliError(lastLines(stopped.stderr));
}

/** Loads the copy beside the data in use; if that fails, the app comes back as it was. */
async function stage(home: InstalledHome, copy: Copy): Promise<void> {
  try {
    await stageCopy(home, copy);
  } catch (error) {
    await unstageCopy(home);
    await bringUp(home);
    const reason = error instanceof Error ? error.message : String(error);
    throw new CliError(`The backup could not be read. Nothing was changed.\n${reason}`);
  }
}

export async function restore(options: RestoreOptions): Promise<void> {
  if (options.from === undefined) {
    throw new CliError("Name the backup folder: khizana restore <folder>");
  }
  const home = requireInstall(options.directory);
  const copy = openCopy(options.from);
  const { info } = copy;
  await requireDocker();
  await requireRestorable(home, copy);
  clack.log.message(
    `Backup of ${info.createdAt}, made by Khizana ${info.version}.\nIt replaces all accounts, pages, apps and files in ${home.directory}.`,
  );
  if (!info.hasFiles) clack.log.warn("This backup holds no uploaded files; those here stay.");
  await requireConsent(options.yes);

  const before = await withProgress("Backing up what is here now", "Backed up", () =>
    createCopy(home, { kind: COPY_KINDS.beforeRestore, withFiles: info.hasFiles }),
  );
  clack.log.info(`To go back: khizana restore ${before.directory}`);
  const restored = await withProgress("Restoring", "Restored", async () => {
    await stopApp(home);
    await stage(home, copy);
    const settings = await swapIn(home, copy);
    const url = webAppUrl(readSettings(home), home.install.port);
    const saved = saveHome(home, {
      install: home.install,
      settings,
      compose: composeFile(home.install, url),
    });
    await bringUp(saved);
    // The restored webhook secret is not the one Telegram was given.
    await connectTelegram(saved);
    return saved;
  });
  clack.log.success(
    `Khizana is running at ${webAppUrl(readSettings(restored), home.install.port)}`,
  );
}
