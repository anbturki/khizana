import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { Glob } from "bun";

const ROOT = join(import.meta.dir, "..");
const OUTPUT = join(ROOT, "THIRD_PARTY_NOTICES.md");
const OWN_SCOPES = ["@khizana/", "khizana"];
const LICENSE_FILE = /^(licen[cs]e|copying|notice)(\.|-|$)/i;

interface Manifest {
  readonly name: string;
  readonly version: string;
  readonly license?: string | { readonly type: string };
  readonly dependencies?: Record<string, string>;
  readonly optionalDependencies?: Record<string, string>;
  readonly peerDependencies?: Record<string, string>;
}

interface Package {
  readonly id: string;
  readonly license: string;
  readonly text: string;
}

function manifestOf(directory: string): Manifest {
  return JSON.parse(readFileSync(join(directory, "package.json"), "utf8")) as Manifest;
}

function locate(name: string, from: string): string | null {
  for (let directory = from; ; directory = dirname(directory)) {
    const candidate = join(directory, "node_modules", name);
    if (existsSync(join(candidate, "package.json"))) return realpathSync(candidate);
    if (directory === dirname(directory)) return null;
  }
}

function licenseText(directory: string): string {
  const files = readdirSync(directory).filter((file) => LICENSE_FILE.test(file));
  return files
    .sort()
    .map((file) => readFileSync(join(directory, file), "utf8").trim())
    .join("\n\n");
}

function licenseName({ license }: Manifest): string {
  if (license === undefined) return "not stated";
  return typeof license === "string" ? license : license.type;
}

const packages = new Map<string, Package>();

function visit(directory: string): void {
  const manifest = manifestOf(directory);
  const id = `${manifest.name}@${manifest.version}`;
  const isOwn = OWN_SCOPES.some((scope) => manifest.name.startsWith(scope));
  if (!isOwn) {
    if (packages.has(id)) return;
    packages.set(id, { id, license: licenseName(manifest), text: licenseText(directory) });
  }
  const wanted = {
    ...manifest.dependencies,
    ...manifest.optionalDependencies,
    ...manifest.peerDependencies,
  };
  for (const name of Object.keys(wanted)) {
    const found = locate(name, directory);
    if (found !== null && !found.startsWith(join(ROOT, "packages"))) visit(found);
  }
}

for (const file of new Glob("{apps,packages}/*/package.json").scanSync(ROOT)) {
  visit(join(ROOT, dirname(file)));
}

const FENCE = "~~~~";
const sorted = [...packages.values()].sort((a, b) => a.id.localeCompare(b.id));
const texts = Map.groupBy(sorted, ({ text }) => text);
const table = sorted.map(({ id, license }) => `| ${id} | ${license} |`).join("\n");
const sections = [...texts]
  .filter(([text]) => text !== "")
  .map(([text, group]) => {
    const names = group.map(({ id }) => id).join(", ");
    return `### ${names}\n\n${FENCE}\n${text}\n${FENCE}`;
  });

const page = `<!-- Made by \`bun run notices\`. -->

# Third-party notices

## Material inside the source

| Material | Author | Licence |
|---|---|---|
| Interface components based on shadcn/ui | shadcn | MIT |
| Plus Jakarta Sans | Tokotype | SIL Open Font License 1.1 |
| IBM Plex Sans Arabic | IBM | SIL Open Font License 1.1 |
| Geist Mono | Vercel, Basement Studio | SIL Open Font License 1.1 |
| The Claude mark | drawn by Simple Icons | CC0 1.0; a trademark of Anthropic |
| The Google mark | Google | a trademark of Google, shown on its sign-in button |

The fonts are downloaded when the web app is built, and served by it. The container images also hold Alpine Linux, Bun and Node.js, each under its own licence inside the image.

## Packages

| Package | Licence |
|---|---|
${table}

## Licence texts

${sections.join("\n\n")}
`;

await Bun.write(OUTPUT, page);
const counts = Map.groupBy(sorted, ({ license }) => license);
for (const [license, group] of counts) process.stdout.write(`${group.length}\t${license}\n`);
