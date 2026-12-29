import type { FileAppPolicy } from "./file-repository";

/** The host's own resources accept their fixed types; every other app asks the base policy. */
export function withHostedFileTypes(
  base: FileAppPolicy,
  hosted: Readonly<Record<string, readonly string[]>>,
): FileAppPolicy {
  return {
    async acceptedTypes(workspaceId, app) {
      if (Object.hasOwn(hosted, app)) return hosted[app] ?? null;
      return base.acceptedTypes(workspaceId, app);
    },
  };
}
