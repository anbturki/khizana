import { SETTING_NAMES, type Setting, type SettingName, settingOf } from "./catalog";
import { type BackupTarget, splitList } from "./kinds";

export type SettingValues = Readonly<Record<string, string | undefined>>;

export interface SettingProblem {
  readonly name: SettingName;
  readonly message: string;
}

function textOf(name: string, values: SettingValues): string {
  return values[name]?.trim() ?? "";
}

function effective(name: SettingName, values: SettingValues): string {
  return textOf(name, values) || (settingOf(name).default ?? "");
}

function missing(setting: Setting, values: SettingValues): string | null {
  if (setting.required) return "Required.";
  const { requiredWhen } = setting;
  if (requiredWhen === undefined) return null;
  const holds = effective(requiredWhen.setting as SettingName, values) === requiredWhen.is;
  return holds ? `Required when ${requiredWhen.setting} is ${requiredWhen.is}.` : null;
}

/** The problem with one value, or null. Never repeats the value: it may be a secret. */
export function checkSetting(name: SettingName, values: SettingValues): string | null {
  const setting = settingOf(name);
  const value = textOf(name, values);
  if (value === "") return missing(setting, values);
  const parsed = setting.shape.safeParse(value);
  return parsed.success ? null : (parsed.error.issues[0]?.message ?? "Not valid.");
}

const PAIRS: readonly (readonly [SettingName, SettingName])[] = [
  ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
  ["SMTP_USER", "SMTP_PASSWORD"],
  ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_JWK"],
];

function checkPair(pair: readonly [SettingName, SettingName], values: SettingValues) {
  const [first, second] = pair;
  const hasFirst = textOf(first, values) !== "";
  const hasSecond = textOf(second, values) !== "";
  if (hasFirst === hasSecond) return [];
  const name = hasFirst ? second : first;
  const other = hasFirst ? first : second;
  return [{ name, message: `Required together with ${other}.` }];
}

function checkSender(values: SettingValues): SettingProblem[] {
  const sends = effective("EMAIL_PROVIDER", values) !== "logging";
  if (!sends || textOf("EMAIL_FROM_ADDRESS", values) !== "") return [];
  return [{ name: "EMAIL_FROM_ADDRESS", message: "Required to send email." }];
}

const BACKUP_NEEDS: Record<BackupTarget, readonly SettingName[]> = {
  s3: [
    "BACKUP_S3_ENDPOINT",
    "BACKUP_S3_BUCKET",
    "BACKUP_S3_ACCESS_KEY_ID",
    "BACKUP_S3_SECRET_ACCESS_KEY",
  ],
};

function checkBackups(values: SettingValues): SettingProblem[] {
  const targets = splitList(textOf("BACKUP_TARGETS", values));
  return Object.entries(BACKUP_NEEDS)
    .filter(([target]) => targets.includes(target))
    .flatMap(([target, names]) =>
      names
        .filter((name) => textOf(name, values) === "")
        .map((name) => ({ name, message: `Required when BACKUP_TARGETS has ${target}.` })),
    );
}

/** Everything wrong with a set of settings, each named; empty when the app can start with them. */
export function checkSettings(values: SettingValues): readonly SettingProblem[] {
  const single = SETTING_NAMES.flatMap((name) => {
    const message = checkSetting(name, values);
    return message === null ? [] : [{ name, message }];
  });
  const pairs = PAIRS.flatMap((pair) => checkPair(pair, values));
  return [...single, ...pairs, ...checkSender(values), ...checkBackups(values)];
}

/** `values` with every blank setting removed or given its default, so a blank line means "not set". */
export function withDefaults(values: SettingValues): Record<string, string | undefined> {
  const filled: Record<string, string | undefined> = { ...values };
  for (const name of SETTING_NAMES) {
    if (textOf(name, values) === "") filled[name] = settingOf(name).default;
  }
  return filled;
}
