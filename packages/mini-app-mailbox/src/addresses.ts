import { ConflictError, NotFoundError } from "@anbase/errors";
import { bindOperation, type MiniAppRecords } from "@khizana/host-sdk";
import { domainViews } from "./domains";
import {
  type Address,
  type AddressView,
  addressOf,
  addressSchema,
  type Claim,
  COLLECTIONS,
  claimSchema,
  countSchema,
  type Domain,
  type DomainView,
  MAILBOX_AUDIT_VERBS,
  MAILBOX_EVENTS,
  MAILBOX_KINDS,
} from "./model";
import {
  clearReservedTagSpec,
  listAddressesSpec,
  releaseAddressSpec,
  requestAddressSpec,
} from "./spec";
import {
  digestId,
  listAll,
  type MailboxContext,
  type MailboxOperation,
  mailDomainsOf,
  newId,
  optionalPort,
  ownerOnly,
  putRecord,
  recordsOf,
  requireOne,
  scanPrefix,
  seesEveryAddress,
  settingsOf,
  updateRecord,
  validationError,
  WORKSPACE,
} from "./store";

const GENERATED_TAG_LENGTH = 10;
const NO_DOMAIN = "Add a domain first, or name one that has been added.";
const TAG_TAKEN = "This tag is already used on that domain.";
const TAG_IN_USE = "An address still uses this tag. Release the address instead.";
export const OVER_CAP = "This connection has reached its limit of addresses. Release one first.";

export async function loadAddresses(records: MiniAppRecords): Promise<Address[]> {
  const all = await listAll(records, COLLECTIONS.addresses, addressSchema);
  return all.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function isVisible(ctx: MailboxContext, address: Address): boolean {
  return seesEveryAddress(ctx) || address.ownerActorId === ctx.actor.id;
}

export async function visibleAddresses(
  ctx: MailboxContext,
  records: MiniAppRecords,
): Promise<Address[]> {
  const all = await loadAddresses(records);
  return all.filter((address) => isVisible(ctx, address));
}

export async function visibleAddress(
  ctx: MailboxContext,
  records: MiniAppRecords,
  addressId: string,
): Promise<Address> {
  const address = await requireOne(records, COLLECTIONS.addresses, addressId, addressSchema);
  if (!isVisible(ctx, address)) throw new NotFoundError();
  return address;
}

export function viewOf(address: Address, domains: readonly DomainView[]): AddressView {
  const domain = domains.find((candidate) => candidate.name === address.domain);
  return { ...address, address: addressOf(address), receiving: domain?.inboundReady ?? false };
}

async function reserveSlot(records: MiniAppRecords, ownerActorId: string, cap: number) {
  const id = await digestId(ownerActorId);
  const target = { collection: COLLECTIONS.addressCounts, id, schema: countSchema };
  await updateRecord(records, target, (current) => {
    const count = current?.count ?? 0;
    if (count >= cap) throw new ConflictError(OVER_CAP);
    return { count: count + 1 };
  });
}

export async function freeSlot(records: MiniAppRecords, ownerActorId: string) {
  const id = await digestId(ownerActorId);
  const target = { collection: COLLECTIONS.addressCounts, id, schema: countSchema };
  await updateRecord(records, target, (current) => {
    const count = current?.count ?? 0;
    return count <= 1 ? null : { count: count - 1 };
  });
}

async function claimTarget(address: Pick<Address, "domain" | "tag">) {
  const id = await digestId(`${address.domain}:${address.tag}`);
  return { collection: COLLECTIONS.addressClaims, id, schema: claimSchema };
}

function isReleasedBy(claim: Claim, ownerActorId: string): boolean {
  return claim.addressId === null && claim.ownerActorId === ownerActorId;
}

/**
 * A released tag stays reserved for its previous owner until the retention purge, so mail sent to it
 * never reaches someone else. A claim that exists but cannot be read counts as taken, never as free.
 */
async function claimTag(records: MiniAppRecords, address: Address): Promise<boolean> {
  const outcome = { reclaimed: false };
  await updateRecord(records, await claimTarget(address), (current, stored) => {
    const reusable = current !== null && isReleasedBy(current, address.ownerActorId);
    if (stored !== null && !reusable) throw new ConflictError(TAG_TAKEN);
    outcome.reclaimed = reusable;
    return { addressId: address.id, ownerActorId: address.ownerActorId, releasedAt: null };
  });
  return outcome.reclaimed;
}

async function releaseTag(records: MiniAppRecords, address: Address, now: Date): Promise<void> {
  await updateRecord(records, await claimTarget(address), () => ({
    addressId: null,
    ownerActorId: address.ownerActorId,
    releasedAt: now.toISOString(),
  }));
}

/** Only a tombstone is cleared, and only if it is still the one read, so a tag retaken meanwhile is kept. */
async function clearTombstone(
  records: MiniAppRecords,
  tag: Pick<Address, "domain" | "tag">,
): Promise<Claim | null> {
  const outcome: { cleared: Claim | null } = { cleared: null };
  await updateRecord(records, await claimTarget(tag), (current, stored) => {
    outcome.cleared = null;
    if (stored === null) return null;
    if (current === null || current.addressId !== null) throw new ConflictError(TAG_IN_USE);
    outcome.cleared = current;
    return null;
  });
  return outcome.cleared;
}

export interface NewAddressInput {
  readonly domain: Pick<Domain, "name">;
  readonly tag: string;
  readonly label: string;
}

/**
 * The tag and the cap are each held by a record written only if nobody else wrote it first, so two
 * requests at once cannot both pass. The tag is claimed first, because only the claim shows whether the
 * owner is taking back its own released tag, whose slot is already held. A released tag keeps its slot until the tombstone is purged, so
 * churning addresses cannot pile up reservations past the cap; its owner takes the slot back with the tag.
 * The records are not one transaction: a crash between them can leave a counted slot or a claimed tag
 * with no address, which refuses too much, never too little. The host route is made before the address
 * record, so a stored address always receives mail.
 */
export async function newAddress(
  ctx: MailboxContext,
  records: MiniAppRecords,
  now: Date,
  input: NewAddressInput,
): Promise<Address> {
  const address: Address = {
    id: newId(),
    domain: input.domain.name,
    tag: input.tag,
    label: input.label,
    ownerActorId: ctx.actor.id,
    ownerLabel: ctx.actor.agent?.name ?? ctx.actor.label,
    createdAt: now.toISOString(),
  };
  const reclaimed = await claimTag(records, address);
  if (!reclaimed) {
    try {
      await reserveSlot(records, ctx.actor.id, settingsOf(ctx).addressCapPerAgent);
    } catch (error) {
      const target = await claimTarget(address);
      await records.delete(WORKSPACE, target.collection, target.id);
      throw error;
    }
  }
  const port = mailDomainsOf(ctx);
  const mailAddress = addressOf(address);
  try {
    await port.routeAddress(mailAddress);
  } catch (error) {
    await releaseTag(records, address, now);
    throw error;
  }
  try {
    await putRecord(records, COLLECTIONS.addresses, address.id, address);
  } catch (error) {
    await releaseTag(records, address, now);
    await port.unrouteAddress(mailAddress);
    throw error;
  }
  await optionalPort(ctx, "events.publish")?.publish({
    name: MAILBOX_EVENTS.addressRequested,
    subject: { kind: MAILBOX_KINDS.address, id: address.id },
    data: { domain: address.domain },
  });
  await ctx.audit.record({
    verb: MAILBOX_AUDIT_VERBS.requested,
    target: { kind: MAILBOX_KINDS.address, id: address.id },
    summary: { domain: address.domain },
  });
  return address;
}

const MAIL_COLLECTIONS = [COLLECTIONS.messages, COLLECTIONS.sent] as const;

async function deleteAllIn(records: MiniAppRecords, collection: string, addressId: string) {
  const ids: string[] = [];
  await scanPrefix(records, collection, `${addressId}.`, (record) => {
    ids.push(record.id);
    return true;
  });
  for (const id of ids) await records.delete(WORKSPACE, collection, id);
  return ids.length;
}

/** Received and sent mail alike. */
export async function deleteMessagesOf(records: MiniAppRecords, addressId: string) {
  let deleted = 0;
  for (const collection of MAIL_COLLECTIONS) {
    deleted += await deleteAllIn(records, collection, addressId);
  }
  return deleted;
}

function chooseDomain(domains: readonly DomainView[], requested: string | undefined) {
  if (requested === undefined) return domains.find((domain) => domain.isDefault);
  return domains.find((domain) => domain.name === requested);
}

export function createAddressOperations(clock: () => Date): MailboxOperation[] {
  const requestAddress = bindOperation(requestAddressSpec, {
    async handle(ctx: MailboxContext, input) {
      const records = recordsOf(ctx);
      const domains = await domainViews(ctx, records);
      const domain = chooseDomain(domains, input.domain);
      if (domain === undefined) throw validationError("domain", NO_DOMAIN);
      const tag = input.tag ?? newId().slice(0, GENERATED_TAG_LENGTH);
      const address = await newAddress(ctx, records, clock(), { domain, tag, label: input.label });
      return { address: viewOf(address, domains) };
    },
  });

  const listAddresses = bindOperation(listAddressesSpec, {
    async handle(ctx: MailboxContext) {
      const records = recordsOf(ctx);
      const [addresses, domains] = await Promise.all([
        visibleAddresses(ctx, records),
        domainViews(ctx, records),
      ]);
      return { addresses: addresses.map((address) => viewOf(address, domains)) };
    },
  });

  /** The route goes first: a failed unroute keeps the address, so a retry leaves no orphaned rule. */
  const releaseAddress = bindOperation(releaseAddressSpec, {
    async handle(ctx: MailboxContext, input) {
      const records = recordsOf(ctx);
      const address = await visibleAddress(ctx, records, input.addressId);
      if (seesEveryAddress(ctx)) ownerOnly(ctx);
      await mailDomainsOf(ctx).unrouteAddress(addressOf(address));
      const deletedMessages = await deleteMessagesOf(records, address.id);
      const released = await records.delete(WORKSPACE, COLLECTIONS.addresses, address.id);
      await releaseTag(records, address, clock());
      await ctx.audit.record({
        verb: MAILBOX_AUDIT_VERBS.released,
        target: { kind: MAILBOX_KINDS.address, id: address.id },
        summary: { deletedMessages },
      });
      return { released, deletedMessages };
    },
  });

  const clearReservedTag = bindOperation(clearReservedTagSpec, {
    async handle(ctx: MailboxContext, input) {
      ownerOnly(ctx);
      const records = recordsOf(ctx);
      const cleared = await clearTombstone(records, { domain: input.name, tag: input.tag });
      if (cleared === null) return { cleared: false };
      await freeSlot(records, cleared.ownerActorId);
      await ctx.audit.record({
        verb: MAILBOX_AUDIT_VERBS.clearedReservedTag,
        target: { kind: MAILBOX_KINDS.domain, id: input.name },
      });
      return { cleared: true };
    },
  });

  return [requestAddress, listAddresses, releaseAddress, clearReservedTag];
}
