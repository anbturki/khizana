import * as clack from "@clack/prompts";
import { checkSetting, type SettingName, settingOf } from "@khizana/settings";
import { Cancelled } from "./errors";

export type Values = Record<string, string>;

export interface Choice<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly hint?: string;
}

function answered<T>(answer: T | typeof clack.CANCEL_SYMBOL): T {
  if (clack.isCancel(answer)) throw new Cancelled();
  return answer;
}

export async function confirm(message: string, initialValue = true): Promise<boolean> {
  return answered(await clack.confirm({ message, initialValue }));
}

export async function choose<T extends string>(
  message: string,
  options: readonly Choice<T>[],
  initialValue: T,
): Promise<T> {
  return answered(
    await clack.select<string>({ message, options: [...options], initialValue }),
  ) as T;
}

export async function chooseMany(
  message: string,
  options: readonly Choice<string>[],
  initialValues: readonly string[],
): Promise<string[]> {
  return answered(await clack.multiselect({ message, options, initialValues, required: false }));
}

/** Asks for one setting; the catalogue decides what counts as valid. */
export async function ask(name: SettingName, message: string, values: Values): Promise<string> {
  const initialValue = values[name] || (settingOf(name).default ?? "");
  const validate = (value: string | undefined) =>
    checkSetting(name, { ...values, [name]: value ?? "" }) ?? undefined;
  return answered(await clack.text({ message, initialValue, validate })).trim();
}

/** Asks without showing the answer. A saved secret is kept by pressing Enter. */
export async function askSecret(
  name: SettingName,
  message: string,
  values: Values,
): Promise<string> {
  const saved = values[name] ?? "";
  const hint = saved === "" ? "" : " (Enter keeps the saved one)";
  const validate = (value: string | undefined) => {
    if (value === undefined || value === "") return saved === "" ? "Required." : undefined;
    return checkSetting(name, { ...values, [name]: value }) ?? undefined;
  };
  return answered(await clack.password({ message: `${message}${hint}`, validate })) || saved;
}
