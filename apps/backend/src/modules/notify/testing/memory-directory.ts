import type { Recipient } from "../core/channel-sender";
import type { NotifyingApp, NotifyingApps, RecipientDirectory } from "../core/recipient-directory";

export interface MemoryRecipients extends RecipientDirectory {
  add(workspaceId: string, recipient: Recipient): void;
  remove(workspaceId: string, userId: string): void;
}

export function createMemoryRecipients(
  initial: Readonly<Record<string, readonly Recipient[]>> = {},
): MemoryRecipients {
  const byWorkspace = new Map<string, Recipient[]>(
    Object.entries(initial).map(([workspaceId, recipients]) => [workspaceId, [...recipients]]),
  );
  return {
    async members(workspaceId, filter) {
      const members = byWorkspace.get(workspaceId) ?? [];
      const userIds = filter.userIds;
      if (userIds === undefined) return members;
      return members.filter((member) => userIds.includes(member.userId));
    },
    add(workspaceId, recipient) {
      const members = byWorkspace.get(workspaceId) ?? [];
      const others = members.filter((member) => member.userId !== recipient.userId);
      byWorkspace.set(workspaceId, [...others, recipient]);
    },
    remove(workspaceId, userId) {
      const members = byWorkspace.get(workspaceId) ?? [];
      byWorkspace.set(
        workspaceId,
        members.filter((member) => member.userId !== userId),
      );
    },
  };
}

export interface MemoryNotifyingApps extends NotifyingApps {
  set(workspaceId: string, app: string, value: NotifyingApp | null): void;
}

export function createMemoryNotifyingApps(): MemoryNotifyingApps {
  const apps = new Map<string, NotifyingApp>();
  const key = (workspaceId: string, app: string) => JSON.stringify([workspaceId, app]);
  return {
    async find(workspaceId, app) {
      return apps.get(key(workspaceId, app)) ?? null;
    },
    set(workspaceId, app, value) {
      if (value === null) apps.delete(key(workspaceId, app));
      else apps.set(key(workspaceId, app), value);
    },
  };
}
