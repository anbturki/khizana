import { afterAll, beforeAll, expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { type Browser, chromium, type Page } from "playwright-core";

const ROOT = join(import.meta.dir, "..");
const PORT = process.env.E2E_PORT ?? "3964";
const ORIGIN = `http://localhost:${PORT}`;
const OWNER = "owner@example.com";
const MINUTES = 60_000;
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

const workspace = mkdtempSync(join(tmpdir(), "khizana-e2e-"));
const home = join(workspace, "home");
const settingsFolder = join(home, ".khizana");
let tarball = "";
let browser: Browser;

async function run(command: string[], env: Record<string, string | undefined>, cwd: string) {
  const child = Bun.spawn(command, { cwd, env, stdin: "ignore", stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  return { code: await child.exited, stdout, output: stdout + stderr };
}

function khizana(...args: string[]) {
  const env = { ...process.env, HOME: home, npm_config_cache: join(workspace, "npm") };
  const command = ["npx", "--yes", `--package=${tarball}`, "khizana", ...args];
  return run(command, env, workspace);
}

async function expectSuccess(...args: string[]): Promise<string> {
  const { code, stdout, output } = await khizana(...args);
  expect(code, output).toBe(0);
  return stdout;
}

beforeAll(async () => {
  mkdirSync(join(home, ".docker"), { recursive: true });
  const plugins = join(homedir(), ".docker", "cli-plugins");
  if (existsSync(plugins)) symlinkSync(plugins, join(home, ".docker", "cli-plugins"));
  const packed = await run(
    ["npm", "pack", "--silent", "--pack-destination", workspace],
    process.env,
    join(ROOT, "packages", "cli"),
  );
  tarball = join(workspace, packed.stdout.trim().split("\n").at(-1) ?? "");
  browser = await chromium.launch({ channel: "chrome" });
}, 2 * MINUTES);

afterAll(async () => {
  await browser?.close();
  if (existsSync(settingsFolder)) await khizana("uninstall", "--delete-data", "--yes");
  rmSync(workspace, { recursive: true, force: true });
}, 2 * MINUTES);

async function signIn(page: Page): Promise<string> {
  const link = (await expectSuccess("sign-in-link")).trim();
  await page.goto(link);
  await page.getByRole("button", { name: "Add app" }).waitFor();
  return new URL(page.url()).pathname;
}

async function installWork(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Add app" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /^Add/ }).first().click();
  await page.getByRole("button", { name: "Install" }).click();
  await page.getByText("Installed", { exact: true }).last().waitFor();
}

async function createPageWithFile(page: Page, workspacePath: string): Promise<string> {
  await page.goto(`${ORIGIN}${workspacePath}/pages`);
  await page.getByLabel("Space name").fill("Notes");
  await page.getByRole("button", { name: "Create space" }).click();
  await page.waitForURL(/\/pages\/[0-9a-f-]{36}/);
  await page.locator(".ProseMirror").last().click();
  await page.keyboard.type("Written by the end-to-end test. ");
  await page.getByRole("button", { name: "Insert an image or file" }).click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("menuitem", { name: "Image" }).click();
  await (await chooser).setFiles({ name: "dot.png", mimeType: "image/png", buffer: PNG });
  await page.locator(".ProseMirror img").waitFor();
  const saved = page.waitForResponse((response) => response.request().method() === "PATCH");
  await page.getByRole("button", { name: "Done" }).click();
  expect((await saved).status()).toBe(200);
  return new URL(page.url()).pathname;
}

async function createKey(page: Page, workspacePath: string): Promise<string> {
  await page.goto(`${ORIGIN}${workspacePath}?settings=agents`);
  await page.getByRole("button", { name: "Connect an agent" }).click();
  await page.getByLabel("Name").fill("e2e");
  await page.getByRole("button", { name: "Create key" }).click();
  return page.getByRole("dialog").getByLabel("Key", { exact: true }).inputValue();
}

async function callMcp(key: string, method: string, params: object): Promise<string> {
  const response = await fetch(`${ORIGIN}/mcp`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const body = await response.text();
  expect(response.status, body).toBe(200);
  return body;
}

/** The page as its owner left it: the text, and an image the server really sends. */
async function expectPage(page: Page, path: string): Promise<void> {
  await page.goto(`${ORIGIN}${path}`);
  await page.getByText("Written by the end-to-end test.").waitFor();
  const image = page.locator('.ProseMirror img, img[alt="dot.png"]').first();
  await image.waitFor();
  await image.evaluate((node: HTMLImageElement) => node.decode());
}

test(
  "a stranger installs Khizana, uses it, moves it with a backup, and removes it",
  async () => {
    const setup = ["setup", "--yes", "--port", PORT, "--owner-email", OWNER, "--build", ROOT];
    await expectSuccess(...setup);
    expect(statSync(join(settingsFolder, "settings.env")).mode & 0o777).toBe(0o600);

    const page = await browser.newPage();
    const workspacePath = await signIn(page);
    await installWork(page);
    const written = await createPageWithFile(page, workspacePath);
    const key = await createKey(page, workspacePath);
    const search = { name: "platform_search_pages", arguments: { query: "end-to-end" } };
    expect(await callMcp(key, "tools/call", search)).toContain("Notes");

    const before = await Bun.file(join(settingsFolder, "settings.env")).text();
    await expectSuccess("setup", "--yes", "--build", ROOT);
    expect(await Bun.file(join(settingsFolder, "settings.env")).text()).toBe(before);

    await expectSuccess("stop");
    await expectSuccess("start");
    await expectPage(page, written);

    await expectSuccess("uninstall", "--yes");
    await expectSuccess("start");
    await expectPage(page, written);

    const copies = join(workspace, "copies");
    await expectSuccess("backup", "--out", copies);
    const [copy = ""] = readdirSync(copies);
    await expectSuccess("uninstall", "--delete-data", "--yes");
    expect(existsSync(settingsFolder)).toBe(false);

    await expectSuccess(...setup);
    await expectSuccess("restore", join(copies, copy), "--yes");
    await expectPage(page, written);
    expect(await callMcp(key, "tools/call", search)).toContain("Notes");
    await expectSuccess("uninstall", "--delete-data", "--yes");
    expect(existsSync(settingsFolder)).toBe(false);
  },
  25 * MINUTES,
);
