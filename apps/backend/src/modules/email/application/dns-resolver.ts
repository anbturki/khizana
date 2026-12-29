export const DNS_RECORD_TYPE = { mx: "MX", txt: "TXT" } as const;
export type DnsRecordType = (typeof DNS_RECORD_TYPE)[keyof typeof DNS_RECORD_TYPE];

export class DnsLookupError extends Error {
  constructor(name: string, type: DnsRecordType) {
    super(`DNS lookup of ${type} ${name} failed`);
    this.name = "DnsLookupError";
  }
}

export interface DnsResolver {
  /** Each record's data as published; empty for a name with no such record. Throws `DnsLookupError`. */
  resolve(name: string, type: DnsRecordType): Promise<readonly string[]>;
}
