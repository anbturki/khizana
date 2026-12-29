import { createServer } from "node:net";
import * as clack from "@clack/prompts";
import { isSettingName, SETTING_NAMES, settingOf, withDefaults } from "@khizana/settings";
import { requireChecks } from "../checks";
import { composeFile } from "../compose-file";
import { compose, requireDocker } from "../docker";
import { Cancelled, CliError } from "../errors";
import { type Home, type Install, newInstallId, openHome, readSettings, saveHome } from "../home";
import { prepareImages, removeLocalImages } from "../images";
import { missingKeys, pushKeys } from "../keys";
import type { Values } from "../prompts";
import {
  bringUp,
  connectTelegram,
  type InstalledHome,
  localUrl,
  requireValid,
  signInLink,
  webAppUrl,
  withProgress,
} from "../run";
import { version } from "../version";
import { confirmPlan, runWizard } from "../wizard";

const DEFAULT_PORT = 3960;
const MAX_PORT = 65_535;
const SECRET_PREFIX = "KHIZANA_";
const SEPARATOR = "=";

export interface SetupOptions {
  readonly directory: string;
  readonly port?: string;
  readonly url?: string;
  readonly ownerEmail?: string;
  readonly set: readonly string[];
  readonly build?: string;
  readonly push: boolean;
  readonly yes: boolean;
  readonly skipChecks: boolean;
}

function portOf(text: string | undefined, saved: number | undefined): number {
  if (text === undefined) return saved ?? DEFAULT_PORT;
  const port = Number(text);
  if (Number.isInteger(port) && port > 0 && port <= MAX_PORT) return port;
  throw new CliError(`--port must be a number from 1 to ${MAX_PORT}.`);
}

function isFree(port: number): Promise<boolean> {
  return new Promise((done) => {
    const server = createServer();
    server.once("error", () => done(false));
    server.listen(port, "127.0.0.1", () => server.close(() => done(true)));
  });
}

async function requirePort(home: Home, port: number): Promise<void> {
  if (home.install?.port === port) {
    const running = await compose({ ...home, install: home.install }, ["ps", "--quiet", "web"]);
    if (running.stdout.trim() !== "") return;
  }
  if (await isFree(port)) return;
  throw new CliError(`Port ${port} is in use. Choose another one: khizana setup --port <number>`);
}

function parsePair(pair: string): [string, string] {
  const at = pair.indexOf(SEPARATOR);
  const name = pair.slice(0, at);
  if (at < 1) throw new CliError(`--set takes NAME=value, such as SESSION_DAYS=30. Got: ${pair}`);
  if (!isSettingName(name)) throw new CliError(`There is no setting named ${name}.`);
  const setting = settingOf(name);
  if (setting.managed && name !== "WEB_APP_URL") {
    throw new CliError(`${name} is set by the installer.`);
  }
  if (setting.secret) {
    throw new CliError(
      `${name} is a secret. Give it as the variable ${SECRET_PREFIX}${name} instead.`,
    );
  }
  return [name, pair.slice(at + 1)];
}

/** What the command line and the environment say; nothing here came from a question. */
function givenValues(options: SetupOptions): Values {
  const values: Values = Object.fromEntries(options.set.map(parsePair));
  if (options.url !== undefined) values.WEB_APP_URL = options.url;
  if (options.ownerEmail !== undefined) values.OWNER_EMAIL = options.ownerEmail;
  for (const name of SETTING_NAMES) {
    const secret = process.env[`${SECRET_PREFIX}${name}`];
    if (settingOf(name).secret && secret !== undefined) values[name] = secret;
  }
  return values;
}

const EMAIL_LABELS: Record<string, string> = {
  logging: "off: sign in with a link from this terminal",
  smtp: "your mail server",
  mailpit: "Mailpit",
};

function planOf(home: Home, values: Values, port: number): readonly string[] {
  const { EMAIL_PROVIDER, STORAGE_PROVIDER, SIGN_UP_POLICY, HOST_MINI_APPS } = withDefaults(values);
  return [
    `Address     ${webAppUrl(values, port)}`,
    `Owner       ${values.OWNER_EMAIL}`,
    `Sign-up     ${SIGN_UP_POLICY}`,
    `Mini-apps   ${HOST_MINI_APPS === "," ? "none" : HOST_MINI_APPS}`,
    `Email       ${EMAIL_LABELS[EMAIL_PROVIDER ?? ""]}`,
    `Files       ${STORAGE_PROVIDER === "s3" ? "S3 bucket" : "this computer"}`,
    `Settings    ${home.directory}`,
  ];
}

async function answersFrom(
  options: SetupOptions,
  home: Home,
  start: Values,
  port: number,
  image: string,
): Promise<Values> {
  const isInteractive = Boolean(process.stdin.isTTY && process.stdout.isTTY) && !options.yes;
  if (!isInteractive) {
    if (options.push) Object.assign(start, await pushKeys(start));
    requireValid({ ...start, ...missingKeys(start) }, "Some settings are missing or wrong:");
    if (!options.skipChecks) {
      const passed = await requireChecks(image, start);
      for (const label of passed) clack.log.success(`${label}: works`);
    }
    return start;
  }
  const { values, wantsPush } = await runWizard({
    values: start,
    localUrl: localUrl(port),
    image,
    wantsPush: options.push,
  });
  if (wantsPush) Object.assign(values, await pushKeys(values));
  if (!(await confirmPlan(planOf(home, values, port)))) throw new Cancelled();
  return values;
}

function moveLocalUrl(values: Values, home: Home, port: number): Values {
  const saved = home.install === null ? undefined : localUrl(home.install.port);
  const isLocal = !values.WEB_APP_URL || values.WEB_APP_URL === saved;
  return isLocal ? { ...values, WEB_APP_URL: localUrl(port) } : values;
}

function warnAboutMovedFiles(home: Home, values: Values): void {
  if (home.install === null) return;
  const before = withDefaults(readSettings(home)).STORAGE_PROVIDER;
  if (before === withDefaults(values).STORAGE_PROVIDER) return;
  clack.log.warn("Files uploaded before this change stay where they are and will not open.");
}

async function showNextStep(home: InstalledHome, url: string): Promise<void> {
  const link = await signInLink(home).catch(() => null);
  if (link === null) {
    clack.outro(`Khizana is running at ${url}`);
    return;
  }
  clack.log.success(`Khizana is running at ${url}`);
  clack.log.message(`Open this link to sign in. It works once, for five minutes:\n${link}`);
  clack.outro("Need another one? Run: npx khizana sign-in-link");
}

export async function setup(options: SetupOptions): Promise<void> {
  clack.intro(`Khizana ${version}`);
  const home = openHome(options.directory);
  const port = portOf(options.port, home.install?.port);
  const id = home.install?.id ?? newInstallId();
  const given = givenValues(options);
  await requireDocker();
  await requirePort(home, port);
  const start = moveLocalUrl({ ...readSettings(home), ...given }, home, port);

  const images = await withProgress(
    options.build === undefined ? "Downloading Khizana" : "Building Khizana, which takes minutes",
    "Khizana is on this computer",
    () => prepareImages(options.build, id),
  );
  const values = await answersFrom(options, home, start, port, images.api).catch(async (error) => {
    const isUnused = images.api !== home.install?.images.api;
    if (isUnused) await removeLocalImages(images);
    throw error;
  });
  Object.assign(values, missingKeys(values));
  warnAboutMovedFiles(home, values);
  requireValid(values, "Some settings are missing or wrong:");

  const install: Install = {
    app: "khizana",
    id,
    version,
    port,
    images,
  };
  const url = webAppUrl(values, port);
  const saved = saveHome(home, { install, settings: values, compose: composeFile(install, url) });
  await withProgress("Starting", "Started", () => bringUp(saved));
  if (await connectTelegram(saved)) clack.log.success("Telegram: messages reach this Khizana");
  await showNextStep(saved, url);
}
