import {
  isKhizanaRule,
  newKhizanaRule,
  ROUTING_RULES_PER_DOMAIN,
  type RoutingRule,
  routesAddress,
  routesDomain,
} from "../adapters/cloudflare-routing-rules";
import { isOneLabelUnder, isSameOrUnder } from "../application/domain-names";
import {
  domainOutsideZone,
  domainReserved,
  provisioningFailed,
  routingLimitReached,
} from "../application/email-errors";
import type { MailDomainProvisioner } from "../application/mail-provisioner";
import { domainOf } from "../application/send-rules";

const WORKER = "khizana-test-worker";
const FOREIGN_WORKER = "another-product";

export interface FakeMailProvisioner extends MailDomainProvisioner {
  readonly provisioned: ReadonlySet<string>;
  readonly provisionCalls: number;
  readonly routingCalls: number;
  /** Literal recipients of the zone's rules, Khizana's and other products' alike. */
  recipients(): string[];
  /** A rule another product made, named and routed like Khizana's except for its Worker. */
  addForeignRule(address: string): void;
  /** The next call fails as the provider would. */
  failNext(): void;
}

/**
 * The zone's rules kept as Cloudflare returns them, judged with the adapter's own ownership rule,
 * so a test proves which rules Khizana would delete.
 */
export function createFakeMailProvisioner(zone: { id: string; name: string }): FakeMailProvisioner {
  const provisioned = new Set<string>();
  let rules: RoutingRule[] = [];
  let failing = false;
  let provisionCalls = 0;
  let routingCalls = 0;
  const owned = (rule: RoutingRule) => isKhizanaRule(rule, WORKER);

  function step(name: string): void {
    if (!isSameOrUnder(name, zone.name)) throw domainOutsideZone();
    if (!failing) return;
    failing = false;
    throw provisioningFailed();
  }

  function addRule(address: string, worker: string): void {
    rules.push({ id: crypto.randomUUID(), ...newKhizanaRule(address, worker) });
  }

  function deleteOwned(selects: (rule: RoutingRule) => boolean): void {
    rules = rules.filter((rule) => !(owned(rule) && selects(rule)));
  }

  return {
    provisioned,
    get provisionCalls() {
      return provisionCalls;
    },
    get routingCalls() {
      return routingCalls;
    },
    recipients() {
      return rules.flatMap((rule) => rule.matchers.flatMap((matcher) => matcher.value ?? []));
    },
    addForeignRule(address) {
      addRule(address, FOREIGN_WORKER);
    },
    failNext() {
      failing = true;
    },
    async provision(name) {
      provisionCalls += 1;
      if (name === zone.name) throw domainReserved();
      if (!isOneLabelUnder(name, zone.name)) throw domainOutsideZone();
      step(name);
      const onDomain = rules.filter((rule) => routesDomain(rule, name));
      if (onDomain.some((rule) => !owned(rule))) throw domainReserved();
      deleteOwned((rule) => routesDomain(rule, name));
      provisioned.add(name);
      return { name, zoneId: zone.id };
    },
    async routeAddress(address) {
      routingCalls += 1;
      const domain = domainOf(address);
      step(domain);
      const match = rules.find((rule) => routesAddress(rule, address));
      if (match !== undefined && !owned(match)) throw domainReserved();
      if (match !== undefined) return;
      const onDomain = rules.filter((rule) => routesDomain(rule, domain));
      if (onDomain.length >= ROUTING_RULES_PER_DOMAIN) throw routingLimitReached();
      addRule(address, WORKER);
    },
    async unrouteAddress(address) {
      routingCalls += 1;
      step(domainOf(address));
      deleteOwned((rule) => routesAddress(rule, address));
    },
    async unrouteDomain(name) {
      routingCalls += 1;
      step(name);
      deleteOwned((rule) => routesDomain(rule, name));
    },
  };
}
