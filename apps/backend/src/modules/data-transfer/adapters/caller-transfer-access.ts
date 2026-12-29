import { ForbiddenError, NotFoundError } from "@anbase/errors";
import { ACCESS_MIN_ROLE } from "@khizana/shared/host";
import type { CallerAppsReader } from "../../mini-apps/core/caller-apps";
import { meetsRole } from "../../workspaces/core/membership-port";
import type { TransferAccess } from "../application/transfer-use-cases";

export function createCallerTransferAccess(
  callerApps: Pick<CallerAppsReader, "loadOne">,
): TransferAccess {
  return {
    async check(ctx, app, access) {
      const { membership, app: callerApp } = await callerApps.loadOne(ctx, app);
      if (callerApp === null || !callerApp.accessible) throw new NotFoundError();
      if (!meetsRole(membership.role, ACCESS_MIN_ROLE[access])) throw new ForbiddenError();
    },
  };
}
