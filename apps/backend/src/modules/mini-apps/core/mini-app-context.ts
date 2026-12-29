import type { HostPermission, MiniAppContext } from "@khizana/host-sdk";
import type { WorkspaceRole } from "@khizana/shared/host";
import type { CallContext } from "../../shared/call-context";
import type { CallerApp } from "./caller-apps";
import type { HostPortBinding } from "./repositories";

/** What an app's operation, job or subscriber sees of the call: its bound ports and nothing more. */
export function toMiniAppContext(
  ctx: CallContext,
  role: WorkspaceRole,
  callerApp: CallerApp,
  binding: HostPortBinding,
): MiniAppContext<never, HostPermission> {
  return {
    workspaceId: ctx.workspaceId,
    app: callerApp.installation.app,
    actor: ctx.actor,
    role,
    requestId: ctx.requestId,
    source: ctx.source,
    settings: callerApp.installation.settings,
    permissions: binding.permissions,
    ports: binding.ports,
    audit: binding.audit,
    members: binding.members,
  };
}
