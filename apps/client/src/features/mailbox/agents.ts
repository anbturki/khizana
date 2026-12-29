import { ROLE_RANK, type WorkspaceRole } from "@khizana/shared/host";
import type { AddressItem, MessageItem } from "./api";
import type { InboxFilters } from "./params";

/** Deleting mail, releasing addresses and changing domains: the server enforces the same rule. */
export function canManageMailbox(role: WorkspaceRole): boolean {
  return ROLE_RANK[role] >= ROLE_RANK.owner;
}

/** One connection and the addresses it holds; the name is what its agent reported. */
export interface AgentGroup {
  readonly id: string;
  readonly name: string;
  readonly addresses: readonly AddressItem[];
}

export function groupByAgent(addresses: readonly AddressItem[]): AgentGroup[] {
  const groups = new Map<string, AddressItem[]>();
  for (const address of addresses) {
    const held = groups.get(address.ownerActorId) ?? [];
    held.push(address);
    groups.set(address.ownerActorId, held);
  }
  return [...groups.entries()].map(([id, held]) => ({
    id,
    name: held[0]?.ownerLabel ?? id,
    addresses: held,
  }));
}

function matchesAddress(address: AddressItem, filters: InboxFilters): boolean {
  if (filters.agent !== null && address.ownerActorId !== filters.agent) return false;
  if (filters.domain !== null && address.domain !== filters.domain) return false;
  return true;
}

/** The messages whose address belongs to the chosen agent and domain. */
export function filterMessages(
  messages: readonly MessageItem[],
  addresses: readonly AddressItem[],
  filters: InboxFilters,
): MessageItem[] {
  const byId = new Map(addresses.map((address) => [address.id, address]));
  const unfiltered = filters.agent === null && filters.domain === null;
  if (unfiltered) return [...messages];
  return messages.filter((message) => {
    const address = byId.get(message.addressId);
    return address !== undefined && matchesAddress(address, filters);
  });
}
