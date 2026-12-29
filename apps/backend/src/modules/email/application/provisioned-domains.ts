import type { MailDomainProvisionStore } from "./mail-domain-store";

/** A domain the operator set up for one workspace; only it may claim, keep and use the name. */
export interface ProvisionedMailDomain {
  readonly name: string;
  readonly workspaceId: string;
}

export interface ProvisionedDomains {
  /** The workspace the name is set up for, or null when it is set up for none. */
  workspaceOf(name: string): Promise<string | null>;
  isProvisioned(name: string, workspaceId: string): Promise<boolean>;
}

/** The deploy's listed domains, plus those an owner provisioned at runtime. */
export function createProvisionedDomains(
  listed: readonly ProvisionedMailDomain[],
  provisions: Pick<MailDomainProvisionStore, "find">,
): ProvisionedDomains {
  async function workspaceOf(name: string): Promise<string | null> {
    const inList = listed.find((domain) => domain.name === name);
    if (inList !== undefined) return inList.workspaceId;
    const row = await provisions.find(name);
    return row?.workspaceId ?? null;
  }

  return {
    workspaceOf,
    async isProvisioned(name, workspaceId) {
      return (await workspaceOf(name)) === workspaceId;
    },
  };
}
