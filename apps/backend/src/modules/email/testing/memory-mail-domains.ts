import type { MailDomainRow, MailDomainStore } from "../application/mail-domain-store";

export function createMemoryMailDomains(clock: () => Date = () => new Date()): MailDomainStore {
  const rows = new Map<string, MailDomainRow>();
  const heldBy = (row: MailDomainRow, workspaceId: string, app: string) =>
    row.workspaceId === workspaceId && row.app === app;

  return {
    async find(name) {
      return rows.get(name) ?? null;
    },
    async listForApp(workspaceId, app) {
      const held = [...rows.values()].filter((row) => heldBy(row, workspaceId, app));
      return held.sort((a, b) => a.name.localeCompare(b.name));
    },
    async insert(row) {
      if (rows.has(row.name)) return null;
      const stored: MailDomainRow = {
        ...row,
        claimedAt: clock(),
        inboundReady: false,
        sendingReady: false,
        checkedAt: null,
      };
      rows.set(row.name, stored);
      return stored;
    },
    async remove(name, workspaceId, app) {
      const row = rows.get(name);
      if (row === undefined || !heldBy(row, workspaceId, app)) return false;
      return rows.delete(name);
    },
    async setReadiness(name, holder, readiness) {
      const row = rows.get(name);
      if (row === undefined || !heldBy(row, holder.workspaceId, holder.app)) return null;
      const updated = { ...row, ...readiness };
      rows.set(name, updated);
      return updated;
    },
  };
}
