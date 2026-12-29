import { ConflictError } from "@anbase/errors";
import {
  bindOperation,
  type MailDomainStatus,
  type MiniAppMailDomains,
  type MiniAppRecords,
} from "@khizana/host-sdk";
import {
  addressSchema,
  COLLECTIONS,
  DEFAULT_DOMAIN_ID,
  DOMAIN_VERIFICATIONS,
  type Domain,
  type DomainView,
  defaultDomainSchema,
  domainSchema,
  MAILBOX_AUDIT_VERBS,
  MAILBOX_KINDS,
} from "./model";
import {
  addDomainSpec,
  checkDomainSpec,
  listDomainsSpec,
  provisionDomainSpec,
  removeDomainSpec,
  setDefaultDomainSpec,
} from "./spec";
import {
  createRecord,
  listAll,
  type MailboxContext,
  type MailboxOperation,
  mailDomainsOf,
  ownerOnly,
  recordsOf,
  requireOne,
  updateRecord,
  WORKSPACE,
} from "./store";

const DOMAIN_EXISTS = "This domain is already added.";
const DOMAIN_IN_USE = "This domain still has addresses. Release them first.";
const IS_THE_DEFAULT = "This is the default domain. Make another domain the default first.";
const [PENDING, VERIFIED] = DOMAIN_VERIFICATIONS;

export type StoredDomain = Domain & { readonly isDefault: boolean };

export async function defaultDomainName(records: MiniAppRecords): Promise<string | null> {
  const record = await records.get(WORKSPACE, COLLECTIONS.config, DEFAULT_DOMAIN_ID);
  const parsed = record === null ? null : defaultDomainSchema.safeParse(record.data);
  return parsed?.success ? parsed.data.name : null;
}

export async function loadDomains(records: MiniAppRecords): Promise<StoredDomain[]> {
  const [all, defaultName] = await Promise.all([
    listAll(records, COLLECTIONS.domains, domainSchema),
    defaultDomainName(records),
  ]);
  const stored = all.map((domain) => ({ ...domain, isDefault: domain.name === defaultName }));
  return stored.sort((a, b) => a.name.localeCompare(b.name));
}

function withReadiness(domain: StoredDomain, status: MailDomainStatus | undefined): DomainView {
  const inboundReady = status?.inboundReady ?? false;
  const sendingReady = status?.sendingReady ?? false;
  const verified = inboundReady || sendingReady;
  return {
    ...domain,
    verification: verified ? VERIFIED : PENDING,
    inboundReady,
    sendingReady,
    checkedAt: status?.checkedAt?.toISOString() ?? null,
  };
}

/** Readiness is the host's: stored records keep only the name, when it was added and the default. */
export async function domainViews(
  ctx: MailboxContext,
  records: MiniAppRecords,
): Promise<DomainView[]> {
  const [stored, live] = await Promise.all([loadDomains(records), mailDomainsOf(ctx).list()]);
  return stored.map((domain) =>
    withReadiness(
      domain,
      live.find((status) => status.name === domain.name),
    ),
  );
}

async function setDefaultDomain(records: MiniAppRecords, name: string | null): Promise<void> {
  await updateRecord(
    records,
    { collection: COLLECTIONS.config, id: DEFAULT_DOMAIN_ID, schema: defaultDomainSchema },
    () => (name === null ? null : { name }),
  );
}

export interface NewDomainInput {
  readonly name: string;
  readonly makeDefault: boolean;
}

/** Stores a domain the host already claimed; a write that fails for any reason but a race gives the claim back. */
export async function storeClaimedDomain(
  records: MiniAppRecords,
  port: MiniAppMailDomains,
  claimed: { input: NewDomainInput; status: MailDomainStatus; now: Date },
): Promise<DomainView> {
  const domain: Domain = { name: claimed.input.name, addedAt: claimed.now.toISOString() };
  try {
    await createRecord(records, COLLECTIONS.domains, domain.name, domain);
  } catch (error) {
    if (error instanceof ConflictError) throw new ConflictError(DOMAIN_EXISTS);
    await port.release(domain.name);
    throw error;
  }
  const hasDefault = (await defaultDomainName(records)) !== null;
  const isDefault = claimed.input.makeDefault || !hasDefault;
  if (isDefault) await setDefaultDomain(records, domain.name);
  return withReadiness({ ...domain, isDefault }, claimed.status);
}

export async function addDomain(
  ctx: MailboxContext,
  records: MiniAppRecords,
  input: NewDomainInput,
  now: Date,
): Promise<DomainView> {
  const port = mailDomainsOf(ctx);
  const existing = await records.get(WORKSPACE, COLLECTIONS.domains, input.name);
  if (existing !== null) throw new ConflictError(DOMAIN_EXISTS);
  const status = await port.claim(input.name);
  return storeClaimedDomain(records, port, { input, status, now });
}

export async function provisionDomain(
  ctx: MailboxContext,
  records: MiniAppRecords,
  input: NewDomainInput,
  now: Date,
): Promise<DomainView> {
  const existing = await records.get(WORKSPACE, COLLECTIONS.domains, input.name);
  if (existing !== null) throw new ConflictError(DOMAIN_EXISTS);
  await mailDomainsOf(ctx).provision(input.name);
  return addDomain(ctx, records, input, now);
}

export async function makeDefaultDomain(
  ctx: MailboxContext,
  records: MiniAppRecords,
  name: string,
): Promise<DomainView> {
  const port = mailDomainsOf(ctx);
  const domain = await requireOne(records, COLLECTIONS.domains, name, domainSchema);
  await setDefaultDomain(records, name);
  const live = await port.list();
  return withReadiness(
    { ...domain, isDefault: true },
    live.find((status) => status.name === name),
  );
}

export function createDomainOperations(clock: () => Date): MailboxOperation[] {
  const addDomainOp = bindOperation(addDomainSpec, {
    async handle(ctx: MailboxContext, input) {
      ownerOnly(ctx);
      const domain = await addDomain(ctx, recordsOf(ctx), input, clock());
      await ctx.audit.record({
        verb: MAILBOX_AUDIT_VERBS.added,
        target: { kind: MAILBOX_KINDS.domain, id: domain.name },
      });
      return { domain };
    },
  });

  const provisionDomainOp = bindOperation(provisionDomainSpec, {
    async handle(ctx: MailboxContext, input) {
      ownerOnly(ctx);
      const domain = await provisionDomain(ctx, recordsOf(ctx), input, clock());
      await ctx.audit.record({
        verb: MAILBOX_AUDIT_VERBS.added,
        target: { kind: MAILBOX_KINDS.domain, id: domain.name },
      });
      return { domain };
    },
  });

  const listDomainsOp = bindOperation(listDomainsSpec, {
    async handle(ctx: MailboxContext) {
      return { domains: await domainViews(ctx, recordsOf(ctx)) };
    },
  });

  const checkDomainOp = bindOperation(checkDomainSpec, {
    async handle(ctx: MailboxContext, input) {
      ownerOnly(ctx);
      const port = mailDomainsOf(ctx);
      const records = recordsOf(ctx);
      const domain = await requireOne(records, COLLECTIONS.domains, input.name, domainSchema);
      const status = await port.check(domain.name);
      const isDefault = (await defaultDomainName(records)) === domain.name;
      await ctx.audit.record({
        verb: MAILBOX_AUDIT_VERBS.checked,
        target: { kind: MAILBOX_KINDS.domain, id: domain.name },
        summary: { inboundReady: status.inboundReady, sendingReady: status.sendingReady },
      });
      return { domain: withReadiness({ ...domain, isDefault }, status) };
    },
  });

  const setDefaultDomainOp = bindOperation(setDefaultDomainSpec, {
    async handle(ctx: MailboxContext, input) {
      ownerOnly(ctx);
      const domain = await makeDefaultDomain(ctx, recordsOf(ctx), input.name);
      await ctx.audit.record({
        verb: MAILBOX_AUDIT_VERBS.madeDefault,
        target: { kind: MAILBOX_KINDS.domain, id: input.name },
      });
      return { domain };
    },
  });

  /** The host claim is released first, so a retry after a failed record delete still finds the record. */
  const removeDomainOp = bindOperation(removeDomainSpec, {
    async handle(ctx: MailboxContext, input) {
      ownerOnly(ctx);
      const port = mailDomainsOf(ctx);
      const records = recordsOf(ctx);
      await requireOne(records, COLLECTIONS.domains, input.name, domainSchema);
      const domains = await loadDomains(records);
      const isDefault = domains.some((domain) => domain.name === input.name && domain.isDefault);
      if (isDefault && domains.length > 1) throw new ConflictError(IS_THE_DEFAULT);
      const addresses = await listAll(records, COLLECTIONS.addresses, addressSchema);
      if (addresses.some((address) => address.domain === input.name)) {
        throw new ConflictError(DOMAIN_IN_USE);
      }
      await port.release(input.name);
      const removed = await records.delete(WORKSPACE, COLLECTIONS.domains, input.name);
      if (isDefault) await setDefaultDomain(records, null);
      await ctx.audit.record({
        verb: MAILBOX_AUDIT_VERBS.removed,
        target: { kind: MAILBOX_KINDS.domain, id: input.name },
      });
      return { removed };
    },
  });

  return [
    addDomainOp,
    provisionDomainOp,
    listDomainsOp,
    checkDomainOp,
    setDefaultDomainOp,
    removeDomainOp,
  ];
}
