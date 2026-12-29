import { blankAsUnset, loadEnv } from "@anbase/env";
import {
  BACKUP_DEFAULTS,
  BACKUP_ENV_KEYS,
  BACKUP_TARGET_KINDS,
  type BackupTargetKind,
} from "@khizana/shared/host";
import { z } from "zod";

const LIST_SEPARATOR = ",";

export interface BackupEnv {
  /** Unset is none: nothing is scheduled and asking for a backup is refused. */
  readonly targets: readonly BackupTargetKind[];
  readonly cron: string;
}

function splitList(value: string): readonly string[] {
  return value
    .split(LIST_SEPARATOR)
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "");
}

const text = z.string().trim().min(1);

const backupEnvSchema = z.object({
  [BACKUP_ENV_KEYS.targets]: z
    .string()
    .default("")
    .transform(splitList)
    .pipe(z.array(z.enum(BACKUP_TARGET_KINDS))),
  [BACKUP_ENV_KEYS.cron]: blankAsUnset(text),
});

/** Throws a ConfigError naming the bad keys, never their values. */
export function loadBackupEnv(env: Record<string, string | undefined>): BackupEnv {
  const parsed = loadEnv(backupEnvSchema, env);
  return {
    targets: [...new Set(parsed[BACKUP_ENV_KEYS.targets])],
    cron: parsed[BACKUP_ENV_KEYS.cron] ?? BACKUP_DEFAULTS.cron,
  };
}
