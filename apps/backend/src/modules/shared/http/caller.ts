import { requestIdPlugin } from "@anbase/elysia";
import { UnauthenticatedError } from "@anbase/errors";
import type { AuditSource } from "@khizana/shared/host";
import { Elysia } from "elysia";
import {
  type ActorResolver,
  type CallContext,
  type Caller,
  MINI_APP_SCOPE_ALL,
} from "../call-context";

export type { Caller };

export interface CallerPluginOptions {
  readonly resolveActor: ActorResolver;
  readonly source: AuditSource;
}

/**
 * Resolves the signed-in caller once per request; a request without one is 401. `derive`, not
 * `resolve`, so the 401 comes before body and query validation: a stranger learns nothing from 422s.
 */
export function callerPlugin(options: CallerPluginOptions) {
  return new Elysia()
    .use(requestIdPlugin)
    .derive({ as: "scoped" }, async ({ request, requestId }) => {
      const actor = await options.resolveActor(request);
      if (actor === null) throw new UnauthenticatedError();
      const caller: Caller = {
        actor,
        requestId,
        source: options.source,
        miniAppScope: MINI_APP_SCOPE_ALL,
      };
      return { caller };
    });
}

export function inWorkspace(caller: Caller, workspaceId: string): CallContext {
  return { ...caller, workspaceId };
}
