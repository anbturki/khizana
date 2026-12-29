import { z } from "zod";
import {
  DNS_RECORD_TYPE,
  DnsLookupError,
  type DnsRecordType,
  type DnsResolver,
} from "../application/dns-resolver";

export type DnsFetch = (url: string, init: RequestInit) => Promise<Response>;

// developers.cloudflare.com/1.1.1.1/encryption/dns-over-https/make-api-requests/dns-json/
const DOH_ENDPOINT = "https://cloudflare-dns.com/dns-query";
const DNS_JSON = "application/dns-json";
const TIMEOUT_MS = 5_000;
// RFC 1035 3.2.2 type codes; RCODE 0 is NOERROR and 3 is NXDOMAIN (RFC 1035 4.1.1).
const TYPE_CODES: Readonly<Record<DnsRecordType, number>> = {
  [DNS_RECORD_TYPE.mx]: 15,
  [DNS_RECORD_TYPE.txt]: 16,
};
const NO_ERROR = 0;
const NAME_ERROR = 3;

const dnsJson = z.object({
  Status: z.number().int(),
  Answer: z.array(z.object({ type: z.number().int(), data: z.string() })).optional(),
});

/** Cloudflare's public resolver over DNS-over-HTTPS, JSON format. Only reads. */
export function createDohDnsResolver(fetchDns: DnsFetch): DnsResolver {
  return {
    async resolve(name, type) {
      const url = new URL(DOH_ENDPOINT);
      url.searchParams.set("name", name);
      url.searchParams.set("type", type);
      let body: z.infer<typeof dnsJson>;
      try {
        const response = await fetchDns(url.toString(), {
          headers: { accept: DNS_JSON },
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!response.ok) throw new DnsLookupError(name, type);
        body = dnsJson.parse(await response.json());
      } catch (error) {
        if (error instanceof DnsLookupError) throw error;
        throw new DnsLookupError(name, type);
      }
      if (body.Status === NAME_ERROR) return [];
      if (body.Status !== NO_ERROR) throw new DnsLookupError(name, type);
      const code = TYPE_CODES[type];
      return (body.Answer ?? []).filter((answer) => answer.type === code).map((a) => a.data);
    },
  };
}
