import { blankAsUnset, loadEnv } from "@anbase/env";
import { HOST_LIMITS, type HostLimits } from "@khizana/shared/host";
import { z } from "zod";

const BYTES_PER_MB = 1_048_576;

const fileLimitsEnvSchema = z.object({
  FILE_MAX_MB: blankAsUnset(z.coerce.number().int().positive()),
  WORKSPACE_STORAGE_MB: blankAsUnset(z.coerce.number().int().positive()),
});

function bytes(megabytes: number | undefined, fallback: number): number {
  return megabytes === undefined ? fallback : megabytes * BYTES_PER_MB;
}

export function loadFileLimits(env: Record<string, string | undefined>): Partial<HostLimits> {
  const parsed = loadEnv(fileLimitsEnvSchema, env);
  return {
    fileMaxBytes: bytes(parsed.FILE_MAX_MB, HOST_LIMITS.fileMaxBytes),
    fileWorkspaceQuotaBytes: bytes(
      parsed.WORKSPACE_STORAGE_MB,
      HOST_LIMITS.fileWorkspaceQuotaBytes,
    ),
  };
}
