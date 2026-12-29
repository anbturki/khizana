import type { Actor } from "@khizana/host-sdk";
import { type CallContext, MINI_APP_SCOPE_ALL } from "../call-context";

export function userActor(userId: string): Actor {
  return { kind: "user", id: userId, userId, label: `User ${userId}` };
}

export function buildCallContext(
  overrides: Partial<CallContext> & Pick<CallContext, "workspaceId">,
): CallContext {
  return {
    actor: userActor("user-1"),
    requestId: "req-test",
    source: "web",
    miniAppScope: MINI_APP_SCOPE_ALL,
    ...overrides,
  };
}
