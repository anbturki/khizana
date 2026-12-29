import { NotFoundError } from "@anbase/errors";
import type { MembershipPort } from "../core/membership-port";

// The production adapter until workspaces exist: no deployed environment may write rows under an
// invented workspace id, because the later foreign key would reject them.
export function createDenyAllMembership(): MembershipPort {
  return {
    async require() {
      throw new NotFoundError();
    },
  };
}
