import { type HostDbExecutor, mailDomain } from "@khizana/db/host";
import { and, eq } from "drizzle-orm";
import type { MailDomainRow, MailDomainStore } from "../application/mail-domain-store";

function heldBy(workspaceId: string, app: string) {
  return and(eq(mailDomain.workspaceId, workspaceId), eq(mailDomain.app, app));
}

export function createDrizzleMailDomains(exec: HostDbExecutor): MailDomainStore {
  return {
    async find(name) {
      const [row] = await exec.select().from(mailDomain).where(eq(mailDomain.name, name)).limit(1);
      return row ?? null;
    },

    async listForApp(workspaceId, app): Promise<readonly MailDomainRow[]> {
      return exec
        .select()
        .from(mailDomain)
        .where(heldBy(workspaceId, app))
        .orderBy(mailDomain.name);
    },

    async insert(row) {
      const [inserted] = await exec
        .insert(mailDomain)
        .values(row)
        .onConflictDoNothing()
        .returning();
      return inserted ?? null;
    },

    async remove(name, workspaceId, app) {
      const removed = await exec
        .delete(mailDomain)
        .where(and(eq(mailDomain.name, name), heldBy(workspaceId, app)))
        .returning({ name: mailDomain.name });
      return removed.length === 1;
    },

    async setReadiness(name, holder, readiness) {
      const [row] = await exec
        .update(mailDomain)
        .set(readiness)
        .where(and(eq(mailDomain.name, name), heldBy(holder.workspaceId, holder.app)))
        .returning();
      return row ?? null;
    },
  };
}
