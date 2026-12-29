import type { DomainItem } from "./api";

// The names Cloudflare Email Routing and Email Service look for, and the records the host's
// readiness check resolves (apps/backend .../email/application/readiness.ts):
// developers.cloudflare.com/email-routing/setup/email-routing-dns-records/ and
// developers.cloudflare.com/email-service/configuration/domains/
const CLOUDFLARE_MX_HOSTS = [
  "route1.mx.cloudflare.net",
  "route2.mx.cloudflare.net",
  "route3.mx.cloudflare.net",
] as const;
const BOUNCE_LABEL = "cf-bounce";
const DKIM_LABEL = "cf-bounce._domainkey";
const DKIM_PREFIX = "v=DKIM1";

export const DNS_RECORD_TYPES = ["MX", "TXT"] as const;
export type DnsRecordType = (typeof DNS_RECORD_TYPES)[number];
const [MX, TXT] = DNS_RECORD_TYPES;

export const DNS_PURPOSES = ["receiving", "sending"] as const;
export type DnsPurpose = (typeof DNS_PURPOSES)[number];
const [RECEIVING, SENDING] = DNS_PURPOSES;

export interface DnsRecord {
  readonly purpose: DnsPurpose;
  readonly type: DnsRecordType;
  readonly name: string;
  readonly value: string;
  /** The value is issued by Cloudflare; only its start is fixed. */
  readonly prefixOnly: boolean;
}

function mxRecords(purpose: DnsPurpose, name: string): DnsRecord[] {
  return CLOUDFLARE_MX_HOSTS.map((host) => ({
    purpose,
    type: MX,
    name,
    value: host,
    prefixOnly: false,
  }));
}

export function requiredRecords(domain: string): DnsRecord[] {
  return [
    ...mxRecords(RECEIVING, domain),
    ...mxRecords(SENDING, `${BOUNCE_LABEL}.${domain}`),
    {
      purpose: SENDING,
      type: TXT,
      name: `${DKIM_LABEL}.${domain}`,
      value: DKIM_PREFIX,
      prefixOnly: true,
    },
  ];
}

export function needsRecords(domain: DomainItem): boolean {
  return !domain.inboundReady || !domain.sendingReady;
}
