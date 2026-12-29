const OPENABLE_PROTOCOLS: readonly string[] = ["https:", "http:"];

/** A link pulled out of mail: its real host shown first, and openable only over http(s). */
export interface MailLink {
  readonly href: string;
  readonly host: string | null;
  readonly openable: boolean;
}

export function readMailLink(href: string): MailLink {
  if (!URL.canParse(href)) return { href, host: null, openable: false };
  const url = new URL(href);
  return { href, host: url.host, openable: OPENABLE_PROTOCOLS.includes(url.protocol) };
}
