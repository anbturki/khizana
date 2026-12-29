import { ConflictError, ForbiddenError, NotFoundError, UnprocessableError } from "@anbase/errors";
import { bindOperation, type MailDomainStatus, type MiniAppMailDomains } from "@khizana/host-sdk";
import { loadAddresses, newAddress, OVER_CAP, visibleAddresses } from "./addresses";
import { loadDomains, makeDefaultDomain, storeClaimedDomain } from "./domains";
import { COLLECTIONS, MAILBOX_AUDIT_VERBS, MAILBOX_KINDS } from "./model";
import {
  exportAddressesSpec,
  exportDomainsSpec,
  importAddressesSpec,
  importDomainsSpec,
} from "./spec";
import {
  type MailboxContext,
  type MailboxOperation,
  mailDomainsOf,
  ownerOnly,
  putRecord,
  recordsOf,
  settingsOf,
} from "./store";

interface Issue {
  readonly path: string;
  readonly message: string;
}

const IMPORT_TARGET = "import";
const CLAIM_REFUSALS = [NotFoundError, ForbiddenError, ConflictError, UnprocessableError] as const;
const NOT_YOURS = "Another connection owns this address; only its owner can relabel it.";

function tally() {
  return { created: 0, updated: 0, unchanged: 0 };
}

function throwIssues(issues: readonly Issue[]): void {
  if (issues.length > 0) throw new UnprocessableError(issues);
}

function duplicateIssues(keys: readonly string[], field: string): Issue[] {
  const seen = new Set<string>();
  const issues: Issue[] = [];
  keys.forEach((key, index) => {
    if (seen.has(key)) issues.push({ path: `items.${index}.${field}`, message: "Listed twice." });
    seen.add(key);
  });
  return issues;
}

function isClaimRefusal(error: unknown): error is Error {
  return CLAIM_REFUSALS.some((refusal) => error instanceof refusal);
}

interface ClaimedDomains {
  readonly statuses: Map<string, MailDomainStatus>;
  readonly issues: Issue[];
}

async function releaseAll(port: MiniAppMailDomains, names: Iterable<string>): Promise<void> {
  for (const name of names) await port.release(name);
}

/** Claims every new name first, so a domain the host refuses is reported by item and nothing is stored. */
async function claimNew(
  port: MiniAppMailDomains,
  fresh: readonly { readonly name: string; readonly index: number }[],
): Promise<ClaimedDomains> {
  const claimed: ClaimedDomains = { statuses: new Map(), issues: [] };
  for (const item of fresh) {
    try {
      claimed.statuses.set(item.name, await port.claim(item.name));
    } catch (error) {
      if (!isClaimRefusal(error)) {
        await releaseAll(port, claimed.statuses.keys());
        throw error;
      }
      claimed.issues.push({ path: `items.${item.index}.name`, message: error.message });
    }
  }
  if (claimed.issues.length > 0) await releaseAll(port, claimed.statuses.keys());
  return claimed;
}

export function createTransferOperations(clock: () => Date): MailboxOperation[] {
  const exportDomains = bindOperation(exportDomainsSpec, {
    async handle(ctx: MailboxContext) {
      const domains = await loadDomains(recordsOf(ctx));
      return { items: domains.map(({ name, isDefault }) => ({ name, isDefault })) };
    },
  });

  const importDomains = bindOperation(importDomainsSpec, {
    async handle(ctx: MailboxContext, input) {
      ownerOnly(ctx);
      const port = mailDomainsOf(ctx);
      const records = recordsOf(ctx);
      const issues = duplicateIssues(
        input.items.map((item) => item.name),
        "name",
      );
      if (input.items.filter((item) => item.isDefault).length > 1) {
        issues.push({ path: "items", message: "At most one domain can be the default." });
      }
      throwIssues(issues);
      const stored = await loadDomains(records);
      const isStored = (name: string) => stored.some((domain) => domain.name === name);
      const fresh = input.items.flatMap((item, index) =>
        isStored(item.name) ? [] : [{ name: item.name, index }],
      );
      const claimed = await claimNew(port, fresh);
      throwIssues(claimed.issues);
      const counts = tally();
      for (const item of input.items) {
        const existing = (await loadDomains(records)).find((domain) => domain.name === item.name);
        const status = claimed.statuses.get(item.name);
        if (existing === undefined && status !== undefined) {
          const domain = { name: item.name, makeDefault: item.isDefault };
          await storeClaimedDomain(records, port, { input: domain, status, now: clock() });
          counts.created += 1;
        } else if (existing !== undefined && item.isDefault && !existing.isDefault) {
          await makeDefaultDomain(ctx, records, existing.name);
          counts.updated += 1;
        } else {
          counts.unchanged += 1;
        }
      }
      await ctx.audit.record({
        verb: MAILBOX_AUDIT_VERBS.imported,
        target: { kind: MAILBOX_KINDS.domain, id: IMPORT_TARGET },
        summary: counts,
      });
      return counts;
    },
  });

  const exportAddresses = bindOperation(exportAddressesSpec, {
    async handle(ctx: MailboxContext) {
      const addresses = await visibleAddresses(ctx, recordsOf(ctx));
      return { items: addresses.map(({ domain, tag, label }) => ({ domain, tag, label })) };
    },
  });

  const importAddresses = bindOperation(importAddressesSpec, {
    async handle(ctx: MailboxContext, input) {
      const records = recordsOf(ctx);
      const [domains, existing] = await Promise.all([loadDomains(records), loadAddresses(records)]);
      const issues = duplicateIssues(
        input.items.map((item) => `${item.domain}/${item.tag}`),
        "tag",
      );
      const known = new Set(domains.map((domain) => domain.name));
      input.items.forEach((item, index) => {
        if (!known.has(item.domain)) {
          issues.push({ path: `items.${index}.domain`, message: "Add this domain first." });
        }
      });
      const match = (item: { domain: string; tag: string }) =>
        existing.find((address) => address.domain === item.domain && address.tag === item.tag);
      const fresh = input.items.filter((item) => match(item) === undefined);
      const owned = existing.filter((address) => address.ownerActorId === ctx.actor.id);
      if (owned.length + fresh.length > settingsOf(ctx).addressCapPerAgent) {
        issues.push({ path: "items", message: OVER_CAP });
      }
      throwIssues(issues);
      for (const item of input.items) {
        const found = match(item);
        if (found !== undefined && found.ownerActorId !== ctx.actor.id) {
          throw new ConflictError(NOT_YOURS);
        }
      }
      const counts = tally();
      for (const item of input.items) {
        const found = match(item);
        const domain = domains.find((candidate) => candidate.name === item.domain);
        if (found !== undefined) {
          const relabel = found.label !== item.label;
          if (relabel) {
            await putRecord(records, COLLECTIONS.addresses, found.id, {
              ...found,
              label: item.label,
            });
          }
          counts[relabel ? "updated" : "unchanged"] += 1;
        } else if (domain !== undefined) {
          await newAddress(ctx, records, clock(), { domain, tag: item.tag, label: item.label });
          counts.created += 1;
        }
      }
      await ctx.audit.record({
        verb: MAILBOX_AUDIT_VERBS.imported,
        target: { kind: MAILBOX_KINDS.address, id: IMPORT_TARGET },
        summary: counts,
      });
      return counts;
    },
  });

  return [exportDomains, importDomains, exportAddresses, importAddresses];
}
