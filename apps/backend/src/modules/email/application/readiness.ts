import { DNS_RECORD_TYPE, type DnsResolver } from "./dns-resolver";

// MX hosts: developers.cloudflare.com/email-routing/setup/email-routing-dns-records/.
// cf-bounce MX, SPF "v=spf1 include:_spf.mx.cloudflare.net ~all" and the cf-bounce._domainkey
// DKIM record: developers.cloudflare.com/email-service/configuration/domains/.
export const CLOUDFLARE_MX_HOSTS = [
  "route1.mx.cloudflare.net",
  "route2.mx.cloudflare.net",
  "route3.mx.cloudflare.net",
] as const;
const BOUNCE_LABEL = "cf-bounce";
const DKIM_NAME = "cf-bounce._domainkey";
const DKIM_PREFIX = "v=DKIM1";
const SPF_VERSION = "v=spf1";
const SPF_INCLUDE = "include:_spf.mx.cloudflare.net";
const TRAILING_DOT = /\.$/;
const QUOTED_CHUNK = /"((?:[^"\\]|\\.)*)"/g;

export interface Readiness {
  readonly inboundReady: boolean;
  readonly sendingReady: boolean;
}

/** An MX record's data is `<priority> <host>`. */
function mxHost(data: string): string {
  const host = data.trim().split(/\s+/).at(-1) ?? "";
  return host.replace(TRAILING_DOT, "").toLowerCase();
}

/** TXT data arrives as one or more quoted strings that together form the value. */
function txtValue(data: string): string {
  const chunks = [...data.matchAll(QUOTED_CHUNK)].map((match) => match[1] ?? "");
  return chunks.length ? chunks.join("") : data;
}

const cloudflareHosts: ReadonlySet<string> = new Set(CLOUDFLARE_MX_HOSTS);

function routesToCloudflare(records: readonly string[]): boolean {
  const hosts = records.map(mxHost);
  return hosts.length > 0 && hosts.every((host) => cloudflareHosts.has(host));
}

function hasSpf(records: readonly string[]): boolean {
  return records.some((record) => {
    const terms = txtValue(record).trim().split(/\s+/);
    return terms[0]?.toLowerCase() === SPF_VERSION && terms.includes(SPF_INCLUDE);
  });
}

function hasDkim(records: readonly string[]): boolean {
  return records.some((record) => txtValue(record).trimStart().startsWith(DKIM_PREFIX));
}

/** Read-only: it only looks the records up. Throws `DnsLookupError` when any lookup fails. */
export async function readReadiness(dns: DnsResolver, domain: string): Promise<Readiness> {
  const [mx, bounceMx, spf, dkim] = await Promise.all([
    dns.resolve(domain, DNS_RECORD_TYPE.mx),
    dns.resolve(`${BOUNCE_LABEL}.${domain}`, DNS_RECORD_TYPE.mx),
    dns.resolve(`${BOUNCE_LABEL}.${domain}`, DNS_RECORD_TYPE.txt),
    dns.resolve(`${DKIM_NAME}.${domain}`, DNS_RECORD_TYPE.txt),
  ]);
  return {
    inboundReady: routesToCloudflare(mx),
    sendingReady: routesToCloudflare(bounceMx) && hasSpf(spf) && hasDkim(dkim),
  };
}
