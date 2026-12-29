import { NotFoundError } from "@anbase/errors";
import type { Logger } from "@anbase/logger";
import { ACCESS_MIN_ROLE, PLATFORM_APP } from "@khizana/shared/host";
import type { AuditPort } from "../../audit/core/audit-port";
import { type CallContext, MINI_APP_SCOPE_ALL } from "../../shared/call-context";
import type { UnitOfWork } from "../../shared/unit-of-work";
import type { Membership, MembershipPort } from "../../workspaces/core/membership-port";
import { requireMember } from "../../workspaces/core/require-member";
import type { WidgetSources } from "./widget-sources";
import type { WidgetRepository, WidgetTxScope } from "./widget-store";
import { resolveSources, toWidgetView, type WidgetView } from "./widget-views";

export interface WidgetUseCaseDeps {
  readonly membership: MembershipPort;
  /** Reads outside a transaction. */
  readonly widgets: WidgetRepository;
  readonly uow: UnitOfWork<WidgetTxScope>;
  readonly sources: WidgetSources;
  readonly failureSink: AuditPort;
  readonly now: () => Date;
  readonly newId: () => string;
  readonly logger: Logger;
}

function reachesPlatform(ctx: CallContext): boolean {
  return ctx.miniAppScope === MINI_APP_SCOPE_ALL || ctx.miniAppScope.includes(PLATFORM_APP);
}

/**
 * A home is the member's own, so every role may arrange it. It is a host resource: a call
 * narrowed to apps that do not name the platform finds no home at all.
 */
export async function homeAccess(
  deps: Pick<WidgetUseCaseDeps, "membership">,
  ctx: CallContext,
): Promise<Membership> {
  const member = await requireMember(deps.membership, ctx, ACCESS_MIN_ROLE.read);
  if (!reachesPlatform(ctx)) throw new NotFoundError();
  return member;
}

export function auditDepsOf(deps: WidgetUseCaseDeps) {
  return { uow: deps.uow, failureSink: deps.failureSink, clock: deps.now };
}

export async function layoutView(
  deps: Pick<WidgetUseCaseDeps, "widgets" | "sources">,
  ctx: CallContext,
  memberId: string,
): Promise<readonly WidgetView[]> {
  const layout = await deps.widgets.listLayout(ctx.workspaceId, memberId);
  const resolved = await resolveSources(deps.sources, ctx, layout);
  return layout.map((widget) => toWidgetView(widget, resolved));
}
