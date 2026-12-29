import { ForbiddenError, NotFoundError } from "@anbase/errors";
import type { Logger } from "@anbase/logger";
import { ACCESS_MIN_ROLE } from "@khizana/shared/host";
import type { InstallationRepository } from "../../mini-apps/core/repositories";
import type { MembershipPort } from "../../workspaces/core/membership-port";
import { MAIL_REJECT_REASON, type MailRouteLookup, type MailRouting } from "./inbound-mail";
import type { MailDomainStore } from "./mail-domain-store";
import type { ProvisionedDomains } from "./provisioned-domains";

export interface WorkspaceOwners {
  /** The longest-standing owner, or null when the workspace has none. */
  firstOwner(workspaceId: string): Promise<string | null>;
}

export interface MailRouteDeps {
  readonly domains: Pick<MailDomainStore, "find">;
  readonly installations: Pick<InstallationRepository, "find">;
  readonly provisioned: ProvisionedDomains;
  readonly membership: MembershipPort;
  readonly owners: WorkspaceOwners;
  readonly logger: Logger;
}

const UNKNOWN_DOMAIN: MailRouting = { routed: false, reason: MAIL_REJECT_REASON.unknownDomain };
const UNAVAILABLE: MailRouting = { routed: false, reason: MAIL_REJECT_REASON.mailboxUnavailable };

/**
 * Mail runs as the member who granted the app, like its recurring jobs; when that member can no
 * longer write, it runs as the workspace's longest-standing owner instead.
 */
export function createMailRoutes(deps: MailRouteDeps): MailRouteLookup {
  async function canWrite(workspaceId: string, userId: string): Promise<boolean> {
    try {
      await deps.membership.require({ workspaceId, userId, minRole: ACCESS_MIN_ROLE.write });
      return true;
    } catch (error) {
      if (error instanceof NotFoundError || error instanceof ForbiddenError) return false;
      throw error;
    }
  }

  async function runAs(workspaceId: string, grantedBy: string): Promise<string | null> {
    if (await canWrite(workspaceId, grantedBy)) return grantedBy;
    return deps.owners.firstOwner(workspaceId);
  }

  return {
    async find(domain) {
      const row = await deps.domains.find(domain);
      if (row === null) return UNKNOWN_DOMAIN;
      const { workspaceId, app } = row;
      const provisioned = await deps.provisioned.isProvisioned(row.name, workspaceId);
      if (!provisioned) return UNKNOWN_DOMAIN;
      const installation = await deps.installations.find(workspaceId, app);
      if (installation === null) return UNAVAILABLE;
      const member = await runAs(workspaceId, installation.grantedBy);
      if (member === null) {
        deps.logger.warn({ workspaceId, app }, "inbound mail has no member to run as");
        return UNAVAILABLE;
      }
      return { routed: true, route: { workspaceId, app, runAs: member } };
    },
  };
}
