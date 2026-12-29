import {
  type ActivationPolicy,
  type EffectiveStatus,
  type MemberChoice,
  type MiniAppAudience,
  ROLE_RANK,
  type WorkspaceRole,
} from "@khizana/shared/host";
import { MINI_APP_SCOPE_ALL, type MiniAppScope } from "../../shared/call-context";

export interface AccessInput {
  readonly status: EffectiveStatus;
  readonly audience: MiniAppAudience;
  readonly role: WorkspaceRole;
  readonly app: string;
  readonly scope: MiniAppScope;
}

function audienceAdmits(audience: MiniAppAudience, role: WorkspaceRole): boolean {
  switch (audience) {
    case "all_members":
      return true;
    case "owners_only":
      return role === "owner";
  }
}

function inScope(app: string, scope: MiniAppScope): boolean {
  return scope === MINI_APP_SCOPE_ALL || scope.includes(app);
}

export function canAccess(input: AccessInput): boolean {
  const installed = input.status === "installed";
  return installed && audienceAdmits(input.audience, input.role) && inScope(input.app, input.scope);
}

const AUDIENCE_REACH = { owners_only: 1, all_members: 2 } as const satisfies Record<
  MiniAppAudience,
  number
>;

/** Whether an app seen by `subscriber` may receive what an app seen by `publisher` published. */
export function audienceWithin(subscriber: MiniAppAudience, publisher: MiniAppAudience): boolean {
  return AUDIENCE_REACH[subscriber] <= AUDIENCE_REACH[publisher];
}

const ALL_MEMBERS_JOB_ROLE_CAP: WorkspaceRole = "editor";

/**
 * The role a job or event delivery acts with. A job of an app every member sees is capped below
 * owner, so it cannot copy owners-only data somewhere every member can read it.
 */
export function jobRole(userRole: WorkspaceRole, audience: MiniAppAudience): WorkspaceRole {
  switch (audience) {
    case "owners_only":
      return userRole;
    case "all_members": {
      const aboveCap = ROLE_RANK[userRole] > ROLE_RANK[ALL_MEMBERS_JOB_ROLE_CAP];
      return aboveCap ? ALL_MEMBERS_JOB_ROLE_CAP : userRole;
    }
  }
}

/** Whether the app appears in the member's lists. Never an access decision. */
export function isShown(policy: ActivationPolicy, choice: MemberChoice | null): boolean {
  switch (policy) {
    case "required":
      return true;
    case "default_on":
      return choice !== "hidden";
    case "opt_in":
      return choice === "shown";
  }
}
