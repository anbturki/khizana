import { join } from "node:path";
import { SETTING_GROUPS, SETTING_NAMES, type SettingGroup, settingOf } from "../src";

const ROOT = join(import.meta.dir, "..", "..", "..");
const CHECK = "--check";
const NOTE = "Made by `bun run settings:generate` from packages/settings/src/catalog.ts.";

const GROUPS = Object.entries(SETTING_GROUPS) as [SettingGroup, string][];

function namesIn(group: SettingGroup) {
  return SETTING_NAMES.filter((name) => settingOf(name).group === group);
}

function needOf(name: (typeof SETTING_NAMES)[number]): string {
  const { required, requiredWhen, generated } = settingOf(name);
  if (generated !== undefined) return "made by setup";
  if (required) return "yes";
  if (requiredWhen === undefined) return "no";
  return `when \`${requiredWhen.setting}\` is \`${requiredWhen.is}\``;
}

function row(name: (typeof SETTING_NAMES)[number]): string {
  const { about, default: fallback, values, secret, managed } = settingOf(name);
  const notes = [
    about,
    values === undefined ? "" : `One of: ${values.map((value) => `\`${value}\``).join(", ")}.`,
    secret ? "Secret." : "",
    managed ? "Set by the installer." : "",
  ];
  const text = notes
    .filter((note) => note !== "")
    .join(" ")
    .replaceAll("|", "\\|");
  const shown = fallback === undefined ? "" : `\`${fallback}\``;
  return `| \`${name}\` | ${shown} | ${needOf(name)} | ${text} |`;
}

function documentation(): string {
  const sections = GROUPS.map(([group, title]) => {
    const rows = namesIn(group).map(row);
    return `## ${title}\n\n| Setting | Default | Needed | What it does |\n|---|---|---|---|\n${rows.join("\n")}\n`;
  });
  return `<!-- ${NOTE} -->\n\n# Settings\n\nChange a value in \`~/.khizana/settings.env\`, then run \`npx khizana start\`. \`npx khizana setup\` asks for the common ones. A blank value means the default, and a wrong one stops the start with its name.\n\n${sections.join("\n")}`;
}

function example(): string {
  const sections = GROUPS.map(([group, title]) => {
    const entries = namesIn(group).map((name) => {
      const setting = settingOf(name);
      const fallback = setting.default === undefined ? "" : ` Default: ${setting.default}`;
      return `# ${setting.about}${fallback}\n${name}=${setting.example ?? ""}`;
    });
    return `## ${title}\n\n${entries.join("\n\n")}\n`;
  });
  return `# ${NOTE}\n# For development. \`bun run dev:setup\` copies it to .env and fills in the keys.\n\n${sections.join("\n")}`;
}

const FILES = { "docs/settings.md": documentation(), ".env.example": example() };

for (const [name, content] of Object.entries(FILES)) {
  const file = Bun.file(join(ROOT, name));
  if (!process.argv.includes(CHECK)) {
    await Bun.write(file, content);
    continue;
  }
  const saved = (await file.exists()) ? await file.text() : "";
  if (saved === content) continue;
  process.stderr.write(`${name} is out of date. Run: bun run settings:generate\n`);
  process.exitCode = 1;
}
