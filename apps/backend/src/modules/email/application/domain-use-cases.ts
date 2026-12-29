import { NotFoundError } from "@anbase/errors";
import type { Logger } from "@anbase/logger";
import type { MailDomainStatus } from "@khizana/host-sdk";
import { ACCESS_MIN_ROLE, type WorkspaceRole } from "@khizana/shared/host";
import { EMAIL_AUDIT_ACTIONS, type EmailAuditAction } from "../../audit/core/audit-actions";
import type { AuditPort, AuditTarget } from "../../audit/core/audit-port";
import { type AuditedCall, changed, runAudited, unchanged } from "../../audit/core/run-audited";
import type { AppAccessPort } from "../../shared/app-access-port";
import type { CallContext } from "../../shared/call-context";
import type { UnitOfWork } from "../../shared/unit-of-work";
import type { MembershipPort } from "../../workspaces/core/membership-port";
import { requireMember } from "../../workspaces/core/require-member";
import { DnsLookupError, type DnsResolver } from "./dns-resolver";
import { DOMAIN_NAME, isSameOrUnder } from "./domain-names";
import {
  domainInvalid,
  domainNotProvisioned,
  domainReserved,
  domainUnavailable,
} from "./email-errors";
import type {
  MailDomainProvisionStore,
  MailDomainRow,
  MailDomainStore,
  MailDomainTxScope,
} from "./mail-domain-store";
import type { MailDomainProvisioner } from "./mail-provisioner";
import type { ProvisionedDomains, ProvisionedMailDomain } from "./provisioned-domains";
import { readReadiness } from "./readiness";
import { domainOf } from "./send-rules";

export interface MailDomainUseCaseDeps {
  readonly appAccess: AppAccessPort;
  readonly membership: MembershipPort;
  readonly provisioned: ProvisionedDomains;
  readonly provisioner: MailDomainProvisioner;
  readonly provisions: Pick<MailDomainProvisionStore, "find">;
  /** Never provisioned, nor any name under them: the sign-in domain and the operator's list. */
  readonly reservedDomains: readonly string[];
  /** The deploy's own list; those names are set up outside Khizana, so never provisioned. */
  readonly listedDomains: readonly ProvisionedMailDomain[];
  readonly domains: Pick<MailDomainStore, "find" | "listForApp">;
  readonly uow: UnitOfWork<MailDomainTxScope>;
  readonly failureSink: AuditPort;
  readonly dns: DnsResolver;
  readonly logger: Logger;
  readonly clock: () => Date;
}

type WorkspaceCall = AuditedCall & { readonly workspaceId: string };

interface RoutingChange {
  readonly action: EmailAuditAction;
  apply(address: string): Promise<void>;
}

const OWNER: WorkspaceRole = "owner";
const DOMAIN_TARGET_KIND = "mail_domain";

export function normalizeDomain(name: string): string {
  return name.trim().toLowerCase();
}

export function toDomainStatus(row: MailDomainRow): MailDomainStatus {
  const { name, inboundReady, sendingReady, checkedAt } = row;
  return { name, inboundReady, sendingReady, checkedAt };
}

function domainTarget(name: string): AuditTarget {
  return { kind: DOMAIN_TARGET_KIND, id: name };
}

function heldBy(row: MailDomainRow, workspaceId: string, app: string): boolean {
  return row.workspaceId === workspaceId && row.app === app;
}

function unclaimedStatus(name: string): MailDomainStatus {
  return { name, inboundReady: false, sendingReady: false, checkedAt: null };
}

/**
 * Mail domains an app claims in its workspace. Khizana writes DNS only through `provision`, in the
 * one zone it is configured for; for any other domain `check` only reads DNS.
 */
export function createMailDomainUseCases(deps: MailDomainUseCaseDeps) {
  const auditDeps = { uow: deps.uow, failureSink: deps.failureSink, clock: deps.clock };

  async function requireApp(ctx: CallContext, app: string): Promise<void> {
    const access = await deps.appAccess.forCaller(ctx);
    if (!access.accessible.has(app)) throw new NotFoundError();
  }

  function stillProvisioned(row: MailDomainRow): Promise<boolean> {
    return deps.provisioned.isProvisioned(row.name, row.workspaceId);
  }

  async function claim(ctx: CallContext, app: string, rawName: string): Promise<MailDomainStatus> {
    await requireApp(ctx, app);
    const name = normalizeDomain(rawName);
    const call: WorkspaceCall = ctx;
    return runAudited(auditDeps, call, {
      action: EMAIL_AUDIT_ACTIONS.domainClaimed,
      app,
      target: domainTarget(name),
      async run(scope) {
        const member = await requireMember(deps.membership, ctx, OWNER);
        const provisioned = await deps.provisioned.isProvisioned(name, ctx.workspaceId);
        if (!provisioned) throw domainNotProvisioned();
        const existing = await scope.mailDomains.find(name);
        if (existing !== null) {
          if (!heldBy(existing, ctx.workspaceId, app)) throw domainUnavailable();
          return unchanged(toDomainStatus(existing));
        }
        const row = { name, workspaceId: ctx.workspaceId, app, claimedBy: member.userId };
        const inserted = await scope.mailDomains.insert(row);
        if (inserted === null) throw domainUnavailable();
        return changed(toDomainStatus(inserted));
      },
    });
  }

  async function release(ctx: CallContext, app: string, rawName: string): Promise<boolean> {
    await requireApp(ctx, app);
    const name = normalizeDomain(rawName);
    const call: WorkspaceCall = ctx;
    return runAudited(auditDeps, call, {
      action: EMAIL_AUDIT_ACTIONS.domainReleased,
      app,
      target: domainTarget(name),
      async run(scope) {
        await requireMember(deps.membership, ctx, OWNER);
        const held = await scope.mailDomains.find(name);
        const provision = await scope.mailDomainProvisions.find(name);
        const heldHere = held !== null && heldBy(held, ctx.workspaceId, app);
        if (heldHere && provision?.workspaceId === ctx.workspaceId) {
          await deps.provisioner.unrouteDomain(name);
        }
        const removed = await scope.mailDomains.remove(name, ctx.workspaceId, app);
        return removed ? changed(true) : unchanged(false);
      },
    });
  }

  async function list(ctx: CallContext, app: string): Promise<readonly MailDomainStatus[]> {
    await requireApp(ctx, app);
    const rows = await deps.domains.listForApp(ctx.workspaceId, app);
    const kept = await Promise.all(rows.map(stillProvisioned));
    return rows.filter((_, index) => kept[index]).map(toDomainStatus);
  }

  async function heldRow(ctx: CallContext, app: string, name: string): Promise<MailDomainRow> {
    const row = await deps.domains.find(name);
    if (row === null || !heldBy(row, ctx.workspaceId, app)) throw new NotFoundError();
    if (!(await stillProvisioned(row))) throw new NotFoundError();
    return row;
  }

  /** A failed lookup keeps the last known flags: it is logged and the stored status returned. */
  async function check(ctx: CallContext, app: string, rawName: string): Promise<MailDomainStatus> {
    await requireApp(ctx, app);
    await requireMember(deps.membership, ctx, ACCESS_MIN_ROLE.write);
    const name = normalizeDomain(rawName);
    const row = await heldRow(ctx, app, name);
    let readiness: Awaited<ReturnType<typeof readReadiness>>;
    try {
      readiness = await readReadiness(deps.dns, name);
    } catch (error) {
      if (!(error instanceof DnsLookupError)) throw error;
      deps.logger.warn({ err: error, domain: name }, "mail domain check failed; flags kept");
      return toDomainStatus(row);
    }
    const call: WorkspaceCall = ctx;
    return runAudited(auditDeps, call, {
      action: EMAIL_AUDIT_ACTIONS.domainChecked,
      app,
      target: domainTarget(name),
      async run(scope) {
        const holder = { workspaceId: ctx.workspaceId, app };
        const checked = { ...readiness, checkedAt: deps.clock() };
        const updated = await scope.mailDomains.setReadiness(name, holder, checked);
        if (updated === null) throw new NotFoundError();
        return changed(toDomainStatus(updated), { summary: { ...readiness } });
      },
    });
  }

  async function currentStatus(
    scope: MailDomainTxScope,
    name: string,
    ctx: WorkspaceCall,
    app: string,
  ) {
    const claimed = await scope.mailDomains.find(name);
    if (claimed === null) return unclaimedStatus(name);
    if (!heldBy(claimed, ctx.workspaceId, app)) throw domainUnavailable();
    return toDomainStatus(claimed);
  }

  function requireProvisionable(name: string): void {
    if (!DOMAIN_NAME.test(name)) throw domainInvalid();
    const reserved = deps.reservedDomains.some((parent) => isSameOrUnder(name, parent));
    const listed = deps.listedDomains.some((domain) => domain.name === name);
    if (reserved || listed) throw domainReserved();
  }

  /** A failed provider step throws before the row is written, so a retry starts over. */
  async function provision(
    ctx: CallContext,
    app: string,
    rawName: string,
  ): Promise<MailDomainStatus> {
    await requireApp(ctx, app);
    const name = normalizeDomain(rawName);
    const call: WorkspaceCall = ctx;
    return runAudited(auditDeps, call, {
      action: EMAIL_AUDIT_ACTIONS.domainProvisioned,
      app,
      target: domainTarget(name),
      async run(scope) {
        const member = await requireMember(deps.membership, ctx, OWNER);
        requireProvisionable(name);
        const setUpFor = await deps.provisioned.workspaceOf(name);
        if (setUpFor !== null && setUpFor !== ctx.workspaceId) throw domainUnavailable();
        const existing = await scope.mailDomainProvisions.find(name);
        const status = await currentStatus(scope, name, call, app);
        if (existing !== null) return unchanged(status);
        const facts = await deps.provisioner.provision(name);
        const row = {
          name,
          workspaceId: ctx.workspaceId,
          zoneId: facts.zoneId,
          provisionedBy: member.userId,
        };
        const inserted = await scope.mailDomainProvisions.insert(row);
        if (inserted === null) throw domainUnavailable();
        return changed(status);
      },
    });
  }

  /** True only for a host-provisioned domain the calling app holds; any other domain is left alone. */
  async function routesThroughHost(ctx: CallContext, app: string, domain: string) {
    const provisioned = await deps.provisions.find(domain);
    if (provisioned === null) return false;
    if (provisioned.workspaceId !== ctx.workspaceId) throw new NotFoundError();
    const row = await deps.domains.find(domain);
    if (row === null || !heldBy(row, ctx.workspaceId, app)) throw new NotFoundError();
    return true;
  }

  async function changeRouting(
    ctx: CallContext,
    app: string,
    rawAddress: string,
    change: RoutingChange,
  ): Promise<void> {
    await requireApp(ctx, app);
    const address = rawAddress.trim().toLowerCase();
    const domain = domainOf(address);
    if (!(await routesThroughHost(ctx, app, domain))) return;
    const call: WorkspaceCall = ctx;
    await runAudited(auditDeps, call, {
      action: change.action,
      app,
      target: domainTarget(domain),
      async run() {
        await requireMember(deps.membership, ctx, ACCESS_MIN_ROLE.write);
        await change.apply(address);
        return changed(undefined);
      },
    });
  }

  const routeChange: RoutingChange = {
    action: EMAIL_AUDIT_ACTIONS.addressRouted,
    apply: (address) => deps.provisioner.routeAddress(address),
  };
  const unrouteChange: RoutingChange = {
    action: EMAIL_AUDIT_ACTIONS.addressUnrouted,
    apply: (address) => deps.provisioner.unrouteAddress(address),
  };

  return {
    claim,
    release,
    list,
    check,
    provision,
    routeAddress: (ctx: CallContext, app: string, address: string) =>
      changeRouting(ctx, app, address, routeChange),
    unrouteAddress: (ctx: CallContext, app: string, address: string) =>
      changeRouting(ctx, app, address, unrouteChange),
  };
}

export type MailDomainUseCases = ReturnType<typeof createMailDomainUseCases>;
