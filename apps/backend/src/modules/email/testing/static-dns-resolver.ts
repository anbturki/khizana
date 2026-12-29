import { DnsLookupError, type DnsRecordType, type DnsResolver } from "../application/dns-resolver";

export interface StaticDnsResolver extends DnsResolver {
  publish(name: string, type: DnsRecordType, records: readonly string[]): void;
  /** Every lookup fails until `recover`. */
  failAll(): void;
  recover(): void;
}

export function createStaticDnsResolver(): StaticDnsResolver {
  const zone = new Map<string, readonly string[]>();
  const keyOf = (name: string, type: DnsRecordType) => `${type} ${name}`;
  let failing = false;
  return {
    async resolve(name, type) {
      if (failing) throw new DnsLookupError(name, type);
      return zone.get(keyOf(name, type)) ?? [];
    },
    publish(name, type, records) {
      zone.set(keyOf(name, type), records);
    },
    failAll() {
      failing = true;
    },
    recover() {
      failing = false;
    },
  };
}
