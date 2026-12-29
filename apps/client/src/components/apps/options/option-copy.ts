import {
  DatabaseZap,
  Eye,
  EyeOff,
  type LucideIcon,
  Power,
  PowerOff,
  Shield,
  Trash2,
} from "lucide-react";
import type { AppOption, AppOptionId } from "@/features/apps/app-options";

export const OPTION_ICONS = {
  hide: EyeOff,
  show: Eye,
  permissions: Shield,
  turn_off: PowerOff,
  turn_on: Power,
  uninstall: Trash2,
  delete_data: DatabaseZap,
} as const satisfies Record<AppOptionId, LucideIcon>;

// next-intl reads a dot as nesting, and option ids are snake_case; these are the message keys.
const OPTION_KEYS = {
  hide: "hide",
  show: "show",
  permissions: "permissions",
  turn_off: "turnOff",
  turn_on: "turnOn",
  uninstall: "uninstall",
  delete_data: "deleteData",
} as const satisfies Record<AppOptionId, string>;

const DESTRUCTIVE_OPTIONS: ReadonlySet<AppOptionId> = new Set(["uninstall", "delete_data"]);

export function isDestructive(id: AppOptionId): boolean {
  return DESTRUCTIVE_OPTIONS.has(id);
}

/** The message keys for an option's title and the line under it. */
export function optionCopyKeys(option: AppOption, canManage: boolean) {
  const key = OPTION_KEYS[option.id];
  if (option.locked) return { title: `${key}.title`, detail: `${key}.locked` };
  const memberView = option.id === "permissions" && !canManage;
  return { title: `${key}.title`, detail: memberView ? `${key}.detailMember` : `${key}.detail` };
}
