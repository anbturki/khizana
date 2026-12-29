import { type HostDbExecutor, mailDomainProvision } from "@khizana/db/host";
import { eq } from "drizzle-orm";
import type { MailDomainProvisionStore } from "../application/mail-domain-store";

export function createDrizzleMailDomainProvisions(exec: HostDbExecutor): MailDomainProvisionStore {
  return {
    async find(name) {
      const [row] = await exec
        .select()
        .from(mailDomainProvision)
        .where(eq(mailDomainProvision.name, name))
        .limit(1);
      return row ?? null;
    },

    async insert(row) {
      const [inserted] = await exec
        .insert(mailDomainProvision)
        .values(row)
        .onConflictDoNothing()
        .returning();
      return inserted ?? null;
    },
  };
}
