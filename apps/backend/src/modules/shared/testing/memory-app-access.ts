import { NotFoundError } from "@anbase/errors";
import type { AppAccess, AppAccessPort } from "../app-access-port";

export type AppAccessByWorkspace = Readonly<Record<string, AppAccess>>;

/** Mirrors the registry: a workspace the caller does not belong to is not found. */
export function createMemoryAppAccess(byWorkspace: AppAccessByWorkspace): AppAccessPort {
  return {
    async forCaller(ctx) {
      const access = byWorkspace[ctx.workspaceId];
      if (access === undefined) throw new NotFoundError();
      return access;
    },
  };
}
