import { SETTING_GROUPS, SETTING_NAMES, type SettingValues, settingOf } from "@khizana/settings";
import { CliError } from "./errors";

const LINE = /^([A-Z][A-Z0-9_]*)=(.*)$/;

export function parseEnv(text: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const [, name, value] = LINE.exec(line) ?? [];
    if (name !== undefined && value !== undefined) values[name] = value;
  }
  return values;
}

function assignment(name: string, value: string): string {
  if (/[\r\n]/.test(value)) throw new CliError(`${name} must be a single line.`);
  return `${name}=${value}`;
}

/** Changes the named values in place, so comments and lines a person added stay as they are. */
export function updateEnv(text: string, changes: SettingValues): string {
  const pending = new Map(Object.entries(changes));
  const lines = text.split(/\r?\n/).map((line) => {
    const name = LINE.exec(line)?.[1];
    if (name === undefined || !pending.has(name)) return line;
    const value = pending.get(name) ?? "";
    pending.delete(name);
    return assignment(name, value);
  });
  const added = [...pending]
    .filter(([, value]) => value !== undefined && value !== "")
    .map(([name, value]) => assignment(name, value ?? ""));
  if (added.length === 0) return lines.join("\n");
  return `${lines.join("\n").trimEnd()}\n${added.join("\n")}\n`;
}

/** Every setting a person can change, each with what it does; blank means its default. */
export function settingsTemplate(): string {
  const groups = Object.entries(SETTING_GROUPS).map(([group, title]) => {
    const names = SETTING_NAMES.filter((name) => {
      const setting = settingOf(name);
      return setting.group === group && !(setting.managed && name !== "WEB_APP_URL");
    }).filter((name) => settingOf(name).group !== "database");
    if (names.length === 0) return "";
    const entries = names.map((name) => {
      const { about, default: fallback } = settingOf(name);
      const note = fallback === undefined ? "" : ` Default: ${fallback}`;
      return `# ${about}${note}\n${name}=`;
    });
    return `## ${title}\n\n${entries.join("\n\n")}\n`;
  });
  return groups.filter((group) => group !== "").join("\n");
}
