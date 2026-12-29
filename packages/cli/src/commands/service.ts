import * as clack from "@clack/prompts";
import { withDefaults } from "@khizana/settings";
import { composeFile } from "../compose-file";
import { COPY_KINDS, createCopy } from "../copies";
import { compose, lastLines, requireDocker } from "../docker";
import { CliError } from "../errors";
import { type Install, readSettings, requireInstall, saveHome } from "../home";
import { prepareImages } from "../images";
import { bringUp, type InstalledHome, signInLink, webAppUrl, withProgress } from "../run";
import { version } from "../version";

async function open(directory: string): Promise<InstalledHome> {
  const home = requireInstall(directory);
  await requireDocker();
  return home;
}

export async function start(directory: string): Promise<void> {
  const home = await open(directory);
  await withProgress("Starting", "Started", () => bringUp(home));
  clack.log.success(`Khizana is running at ${webAppUrl(readSettings(home), home.install.port)}`);
}

export async function stop(directory: string): Promise<void> {
  const home = await open(directory);
  await withProgress("Stopping", "Stopped. Your data is kept.", async () => {
    const result = await compose(home, ["stop"]);
    if (result.code !== 0) throw new CliError(lastLines(result.stderr));
  });
}

interface ServiceState {
  readonly Service: string;
  readonly State: string;
  readonly Health: string;
}

const LONG_RUNNING = ["web", "api", "postgres"] as const;

function serviceStates(output: string): readonly ServiceState[] {
  return output
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => JSON.parse(line) as ServiceState);
}

export async function status(directory: string): Promise<void> {
  const home = await open(directory);
  const result = await compose(home, ["ps", "--all", "--format", "json"]);
  const states = serviceStates(result.stdout);
  const parts = LONG_RUNNING.map((name) => {
    const found = states.find(({ Service }) => Service === name);
    return { name, state: found?.Health || found?.State || "stopped" };
  });
  const settings = withDefaults(readSettings(home));
  const lines = [
    `Address    ${webAppUrl(readSettings(home), home.install.port)}`,
    `Version    ${home.install.version}`,
    `Settings   ${home.directory}`,
    `Email      ${settings.EMAIL_PROVIDER === "logging" ? "off" : settings.EMAIL_PROVIDER}`,
    ...parts.map(({ name, state }) => `${name.padEnd(10)} ${state}`),
  ];
  clack.log.message(lines.join("\n"));
  if (parts.some(({ state }) => state !== "healthy")) {
    clack.log.warn("Not everything is running. Try: npx khizana start");
    process.exitCode = 1;
  }
}

export async function logs(directory: string): Promise<void> {
  const home = await open(directory);
  await compose(home, ["logs", "--tail", "200"], { show: true });
}

export async function printSignInLink(directory: string, email?: string): Promise<void> {
  const home = await open(directory);
  process.stdout.write(`${await signInLink(home, email)}\n`);
}

interface FailedUpgrade {
  readonly previous: InstalledHome;
  readonly backup: string;
  readonly cause: string;
}

/** Starts the version that ran before, then says what happened to the upgrade. */
async function goBack({ previous, backup, cause }: FailedUpgrade): Promise<never> {
  const { install } = previous;
  const url = webAppUrl(readSettings(previous), install.port);
  const home = saveHome(previous, { install, settings: {}, compose: composeFile(install, url) });
  const isRunning = await withProgress("Starting the version you had", "Started", () =>
    bringUp(home),
  ).then(
    () => true,
    () => false,
  );
  const outcome = isRunning
    ? `Khizana ${install.version} is running again.`
    : `Khizana ${install.version} did not start again either. Your data before the upgrade: khizana restore ${backup}`;
  throw new CliError(`The upgrade to ${version} did not work. ${outcome}\n\n${cause}`);
}

export async function upgrade(directory: string, build: string | undefined): Promise<void> {
  const home = await open(directory);
  if (home.install.images.local && build === undefined) {
    throw new CliError("This Khizana was built from source. Upgrade it with --build <folder>.");
  }
  const images = await withProgress(`Getting Khizana ${version}`, "Ready", () =>
    prepareImages(build, home.install.id),
  );
  const backup = await withProgress("Backing up the database", "Backed up", () =>
    createCopy(home, { kind: COPY_KINDS.beforeUpgrade, withFiles: false }),
  );
  clack.log.info(`Backup: ${backup.directory}`);
  const install: Install = { ...home.install, version, images };
  const url = webAppUrl(readSettings(home), install.port);
  const saved = saveHome(home, { install, settings: {}, compose: composeFile(install, url) });
  try {
    await withProgress("Starting", "Started", () => bringUp(saved));
  } catch (error) {
    if (!(error instanceof CliError)) throw error;
    await goBack({ previous: home, backup: backup.directory, cause: error.message });
  }
  clack.log.success(`Khizana ${version} is running at ${url}`);
}
