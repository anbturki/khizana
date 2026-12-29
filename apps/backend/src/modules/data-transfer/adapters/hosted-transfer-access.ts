import { ACCESS_MIN_ROLE } from "@khizana/shared/host";
import type { MembershipPort } from "../../workspaces/core/membership-port";
import { requireMember } from "../../workspaces/core/require-member";
import type { TransferAccess } from "../application/transfer-use-cases";

/** The host's own data is open to members by role; every app still goes through the base check. */
export function withHostedTransferAccess(
  base: TransferAccess,
  membership: MembershipPort,
  hostedApps: readonly string[],
): TransferAccess {
  return {
    async check(ctx, app, access) {
      if (!hostedApps.includes(app)) return base.check(ctx, app, access);
      await requireMember(membership, ctx, ACCESS_MIN_ROLE[access]);
    },
  };
}
