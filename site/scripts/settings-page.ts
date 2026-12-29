import { readFileSync, writeFileSync } from "node:fs";

const SOURCE = "../docs/settings.md";
const PAGE = "content/docs/configuration.mdx";
const START = "{/* settings:start */}";
const END = "{/* settings:end */}";
const CHECK = "--check";
const FIRST_GROUP = "\n## ";
const CODE_SPAN = /(`[^`]*`)/;

function escapeMdx(line: string): string {
  return line
    .split(CODE_SPAN)
    .map((part) => (part.startsWith("`") ? part : part.replace(/[<{]/g, "\\$&")))
    .join("");
}

function tablesOf(settings: string): string {
  const start = settings.indexOf(FIRST_GROUP);
  if (start === -1) throw new Error(`No settings were found in ${SOURCE}.`);
  return settings.slice(start).trim().replaceAll("\n## ", "\n### ").replace(/^## /, "### ");
}

function withTables(page: string, tables: string): string {
  const start = page.indexOf(START);
  const end = page.indexOf(END);
  if (start === -1 || end < start) throw new Error(`${PAGE} has lost its settings markers.`);
  return `${page.slice(0, start + START.length)}\n\n${tables}\n\n${page.slice(end)}`;
}

const page = readFileSync(PAGE, "utf8");
const settings = readFileSync(SOURCE, "utf8");
const tables = tablesOf(settings).split("\n").map(escapeMdx).join("\n");
const next = withTables(page, tables);
const isCheck = process.argv.includes(CHECK);

if (!isCheck) writeFileSync(PAGE, next);
if (isCheck && next !== page) {
  process.stderr.write("configuration.mdx is out of date. Run: bun run settings-page\n");
  process.exitCode = 1;
}
