import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { docker, lastLines } from "./docker";
import { CliError } from "./errors";
import type { Images } from "./home";
import { version } from "./version";

const REGISTRY = "ghcr.io/anbturki/khizana";
const LOCAL = "khizana-local";
const TARGETS = ["api", "web"] as const;

async function exists(image: string): Promise<boolean> {
  return (await docker(["image", "inspect", image])).code === 0;
}

function isSource(folder: string): boolean {
  const manifest = join(folder, "package.json");
  if (!existsSync(manifest) || !existsSync(join(folder, "Dockerfile"))) return false;
  return readFileSync(manifest, "utf8").includes('"@khizana/root"');
}

async function build(folder: string, installId: string): Promise<Images> {
  const source = resolve(folder);
  if (!isSource(source)) throw new CliError(`${source} is not a copy of the Khizana source.`);
  // Each install has its own tag, so removing one never takes the image of another.
  const tag = `${version}-${installId}`;
  const images = { api: `${LOCAL}-api:${tag}`, web: `${LOCAL}-web:${tag}`, local: true };
  for (const target of TARGETS) {
    const result = await docker(["build", "--target", target, "--tag", images[target], source]);
    if (result.code !== 0) {
      throw new CliError(`The ${target} image could not be built.\n${lastLines(result.stderr)}`);
    }
  }
  return images;
}

async function pull(): Promise<Images> {
  const images = {
    api: `${REGISTRY}-api:${version}`,
    web: `${REGISTRY}-web:${version}`,
    local: false,
  };
  for (const target of TARGETS) {
    if (await exists(images[target])) continue;
    const result = await docker(["pull", images[target]]);
    if (result.code === 0) continue;
    throw new CliError(
      `${images[target]} could not be downloaded.\n${lastLines(result.stderr)}\nTo build it instead, give a copy of the source: khizana setup --build <folder>`,
    );
  }
  return images;
}

/** Downloads this version's images, or builds them from a copy of the source. */
export function prepareImages(source: string | undefined, installId: string): Promise<Images> {
  return source === undefined ? pull() : build(source, installId);
}

export async function removeLocalImages(images: Images): Promise<void> {
  if (!images.local) return;
  await docker(["image", "rm", images.api, images.web]);
}
