import type { AppDataPurger } from "../../shared/app-data-purger";
import type { MailDomainProvisionStore, MailDomainStore } from "./mail-domain-store";
import type { MailDomainProvisioner } from "./mail-provisioner";

export interface MailDomainPurgerDeps {
  readonly domains: Pick<MailDomainStore, "listForApp" | "remove">;
  readonly provisions: Pick<MailDomainProvisionStore, "find">;
  readonly provisioner: Pick<MailDomainProvisioner, "unrouteDomain">;
}

/**
 * A purged app gives its domains back, so the workspace can claim them for another app. A
 * provisioned domain loses its routing rules first, so a failure leaves the claim to retry.
 */
export function createMailDomainPurger(deps: MailDomainPurgerDeps): AppDataPurger {
  return {
    kind: "mail_domains",
    async purgeBatch({ workspaceId, app }, limit) {
      const batch = (await deps.domains.listForApp(workspaceId, app)).slice(0, limit);
      for (const { name } of batch) {
        const provision = await deps.provisions.find(name);
        if (provision?.workspaceId === workspaceId) await deps.provisioner.unrouteDomain(name);
        await deps.domains.remove(name, workspaceId, app);
      }
      return batch.length;
    },
  };
}
