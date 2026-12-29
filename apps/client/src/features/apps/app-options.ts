import type { Installation } from "./api";
import { HOME_CHOICES, homeChoice } from "./status";

export const APP_OPTION_IDS = [
  "hide",
  "show",
  "permissions",
  "turn_off",
  "turn_on",
  "uninstall",
  "delete_data",
] as const;
export type AppOptionId = (typeof APP_OPTION_IDS)[number];

export interface AppOption {
  readonly id: AppOptionId;
  /** Shown but not actionable; the menu says why. */
  readonly locked: boolean;
}

const DISABLED = "disabled" satisfies Installation["status"];
const REQUIRED_POLICY = "required" satisfies Installation["activationPolicy"];

function visibilityOption(installation: Installation): AppOption | null {
  if (installation.accessible && installation.activationPolicy === REQUIRED_POLICY) {
    return { id: "hide", locked: true };
  }
  const choice = homeChoice(installation);
  if (choice === null) return null;
  return { id: choice === HOME_CHOICES.hide ? "hide" : "show", locked: false };
}

/** The options menu for an installed app: the member's own choices, then the owner's. */
export function appOptions(installation: Installation, canManage: boolean): AppOption[] {
  const options: AppOption[] = [];
  const visibility = visibilityOption(installation);
  if (visibility !== null) options.push(visibility);
  options.push({ id: "permissions", locked: false });
  if (!canManage) return options;
  const turnedOff = installation.status === DISABLED;
  options.push({ id: turnedOff ? "turn_on" : "turn_off", locked: false });
  options.push({ id: "uninstall", locked: false });
  options.push({ id: "delete_data", locked: false });
  return options;
}
