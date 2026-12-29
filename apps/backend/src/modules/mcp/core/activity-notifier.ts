import type { Logger } from "@anbase/logger";
import type { NotifyInput } from "@khizana/host-sdk";
import { NOTIFY_RECIPIENT_KIND } from "@khizana/shared/host";
import type { NotifyUseCases } from "../../notify/core/use-case-types";
import type { McpTool, McpToolContext } from "./tool";

const WINDOW_MS = 10 * 60_000;
const OWNER_ROLE = "owner";

/** Called after an app tool changed something; it must never decide the outcome of the call. */
export interface McpActivityNotifier {
  wrote(context: McpToolContext, tool: McpTool): Promise<void>;
}

export interface ActivityNotifierDeps {
  readonly notify: Pick<NotifyUseCases, "sendNotification">;
  readonly clock: () => Date;
  readonly logger: Logger;
}

/**
 * One notification per connection and app in each ten-minute window, to the member whose agent
 * acted and to the workspace owners. The notification key stops a second row; the set below only
 * saves the repeat calls inside one isolate.
 */
export function createActivityNotifier(deps: ActivityNotifierDeps): McpActivityNotifier {
  let announced = new Set<string>();
  let announcedWindow = -1;

  function firstInWindow(window: number, mark: string): boolean {
    if (window !== announcedWindow) {
      announcedWindow = window;
      announced = new Set();
    }
    if (announced.has(mark)) return false;
    announced.add(mark);
    return true;
  }

  return {
    async wrote(context, tool) {
      const { principal, call } = context;
      const window = Math.floor(deps.clock().getTime() / WINDOW_MS);
      const key = `agent:${principal.connectionId}:${tool.app}:${window}`;
      if (!firstInWindow(window, key)) return;
      const appName = context.apps.find((shown) => shown.app === tool.app)?.name ?? tool.app;
      const content = {
        title: `Agent changes in ${appName}`,
        body: `${principal.connectionName} used "${tool.descriptor.title}".`,
        key,
        category: "agent_activity",
      } satisfies Pick<NotifyInput, "title" | "body" | "key" | "category">;
      const toActor = { kind: NOTIFY_RECIPIENT_KIND.users, userIds: [principal.userId] } as const;
      const toOwners = { kind: NOTIFY_RECIPIENT_KIND.members, minRole: OWNER_ROLE } as const;
      try {
        await deps.notify.sendNotification(call, tool.app, { ...content, to: toActor });
        await deps.notify.sendNotification(call, tool.app, { ...content, to: toOwners });
      } catch (error) {
        deps.logger.warn({ err: error, app: tool.app }, "agent activity could not be announced");
      }
    },
  };
}
