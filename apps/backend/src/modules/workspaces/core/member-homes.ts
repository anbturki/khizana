import type { AuditedScope } from "../../audit/core/run-audited";

/** What a member keeps for themselves in a workspace and loses when they leave it. */
export interface MemberHomes {
  removeHome(workspaceId: string, memberId: string): Promise<void>;
}

export interface WorkspaceTxScope extends AuditedScope {
  readonly memberHomes: MemberHomes;
}
