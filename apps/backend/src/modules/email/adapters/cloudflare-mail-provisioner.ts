import type { Logger } from "@anbase/logger";
import { z } from "zod";
import { isOneLabelUnder, isSameOrUnder } from "../application/domain-names";
import {
  domainOutsideZone,
  domainReserved,
  routingLimitReached,
} from "../application/email-errors";
import type {
  MailDomainProvisioner,
  ProvisionedDomainFacts,
} from "../application/mail-provisioner";
import { domainOf } from "../application/send-rules";
import {
  CLOUDFLARE_METHODS,
  type CloudflareApi,
  type CloudflareFetch,
  createCloudflareApi,
} from "./cloudflare-api";
import {
  isKhizanaRule,
  newKhizanaRule,
  ROUTING_RULES_PER_DOMAIN,
  type RoutingRule,
  routesAddress,
  routesDomain,
  routingRuleSchema,
} from "./cloudflare-routing-rules";

export interface CloudflareMailProvisionerOptions {
  readonly apiToken: string;
  readonly zoneId: string;
  readonly inboundWorkerName: string;
  readonly fetch: CloudflareFetch;
  readonly logger: Logger;
}

const RULES_PER_PAGE = "50";

const zoneSchema = z.object({ id: z.string(), name: z.string() });
const sendingSubdomainSchema = z.object({
  tag: z.string(),
  name: z.string(),
  enabled: z.boolean(),
});

/**
 * Cloudflare Email Service in one zone. Cloudflare writes and locks the MX, SPF and DKIM records
 * itself, so this adapter never creates a DNS record directly.
 */
export function createCloudflareMailProvisioner(
  options: CloudflareMailProvisionerOptions,
): MailDomainProvisioner {
  const api: CloudflareApi = createCloudflareApi(options);
  const zonePath = `/zones/${options.zoneId}`;
  let zoneName: string | null = null;

  async function readZoneName(): Promise<string> {
    if (zoneName !== null) return zoneName;
    const zone = await api.call({
      method: CLOUDFLARE_METHODS.get,
      path: zonePath,
      result: zoneSchema,
    });
    zoneName = zone.name.toLowerCase();
    return zoneName;
  }

  async function requireInZone(name: string): Promise<void> {
    if (!isSameOrUnder(name, await readZoneName())) throw domainOutsideZone();
  }

  const ownedByKhizana = (rule: RoutingRule) => isKhizanaRule(rule, options.inboundWorkerName);

  /** The create call's behaviour on an already enabled name is undocumented, so it is listed first. */
  async function enableSending(name: string): Promise<void> {
    const path = `${zonePath}/email/sending/subdomains`;
    const existing = await api.call({
      method: CLOUDFLARE_METHODS.get,
      path,
      result: z.array(sendingSubdomainSchema),
    });
    const match = existing.find((subdomain) => subdomain.name.toLowerCase() === name);
    if (match?.enabled) return;
    await api.call({ method: CLOUDFLARE_METHODS.post, path, body: { name }, result: z.unknown() });
  }

  async function enableRouting(name: string): Promise<void> {
    await api.call({
      method: CLOUDFLARE_METHODS.post,
      path: `${zonePath}/email/routing/dns`,
      body: { name },
      result: z.unknown(),
    });
  }

  async function listRules(): Promise<RoutingRule[]> {
    const all: RoutingRule[] = [];
    for (let page = 1; ; page += 1) {
      const listed = await api.page({
        method: CLOUDFLARE_METHODS.get,
        path: `${zonePath}/email/routing/rules`,
        query: { page: String(page), per_page: RULES_PER_PAGE },
        result: z.array(routingRuleSchema),
      });
      all.push(...listed.result);
      const lastPage = page >= listed.totalPages || !listed.result.length;
      if (lastPage) return all;
    }
  }

  async function deleteRules(rules: readonly RoutingRule[]): Promise<void> {
    for (const rule of rules) {
      await api.call({
        method: CLOUDFLARE_METHODS.delete,
        path: `${zonePath}/email/routing/rules/${rule.id}`,
        result: z.unknown(),
      });
    }
  }

  /** The zone apex is shared with other products, so only one label under it is ever set up. */
  async function requireOwnableName(name: string): Promise<void> {
    const zone = await readZoneName();
    if (name === zone) throw domainReserved();
    if (!isOneLabelUnder(name, zone)) throw domainOutsideZone();
  }

  async function provision(name: string): Promise<ProvisionedDomainFacts> {
    await requireOwnableName(name);
    const onDomain = (await listRules()).filter((rule) => routesDomain(rule, name));
    if (onDomain.some((rule) => !ownedByKhizana(rule))) throw domainReserved();
    await deleteRules(onDomain);
    await enableSending(name);
    await enableRouting(name);
    return { name, zoneId: options.zoneId };
  }

  async function routeAddress(rawAddress: string): Promise<void> {
    const address = rawAddress.toLowerCase();
    const domain = domainOf(address);
    await requireInZone(domain);
    const rules = await listRules();
    const match = rules.find((rule) => routesAddress(rule, address));
    if (match !== undefined && !ownedByKhizana(match)) throw domainReserved();
    if (match !== undefined) return;
    const onDomain = rules.filter((rule) => routesDomain(rule, domain));
    if (onDomain.length >= ROUTING_RULES_PER_DOMAIN) throw routingLimitReached();
    await api.call({
      method: CLOUDFLARE_METHODS.post,
      path: `${zonePath}/email/routing/rules`,
      body: newKhizanaRule(address, options.inboundWorkerName),
      result: z.unknown(),
    });
  }

  async function unrouteAddress(rawAddress: string): Promise<void> {
    const address = rawAddress.toLowerCase();
    await requireInZone(domainOf(address));
    const owned = (await listRules()).filter(
      (rule) => ownedByKhizana(rule) && routesAddress(rule, address),
    );
    await deleteRules(owned);
  }

  async function unrouteDomain(name: string): Promise<void> {
    await requireInZone(name);
    const owned = (await listRules()).filter(
      (rule) => ownedByKhizana(rule) && routesDomain(rule, name),
    );
    await deleteRules(owned);
  }

  return { provision, routeAddress, unrouteAddress, unrouteDomain };
}
