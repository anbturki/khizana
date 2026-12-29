import {
  domainNameSchema,
  idSchema,
  MAILBOX_APP_ID,
  messageIdSchema,
} from "@khizana/mini-app-mailbox";
import { appPagePath } from "@/lib/routes";

export const MAILBOX_SCREENS = ["agents", "inbox", "sent", "settings"] as const;
export type MailboxScreen = (typeof MAILBOX_SCREENS)[number];
export const MAILBOX_SCREEN = {
  agents: "agents",
  inbox: "inbox",
  sent: "sent",
  settings: "settings",
} as const satisfies { readonly [Screen in MailboxScreen]: Screen };

/** Every query parameter the Mailbox pages read; nothing else in the app spells one. */
export const MAILBOX_PARAMS = {
  message: "message",
  agent: "agent",
  address: "address",
  domain: "domain",
  addDomain: "add-domain",
  sent: "sent",
  compose: "compose",
} as const;
export type MailboxParam = (typeof MAILBOX_PARAMS)[keyof typeof MAILBOX_PARAMS];

export const INBOX_FILTERS = [
  MAILBOX_PARAMS.agent,
  MAILBOX_PARAMS.address,
  MAILBOX_PARAMS.domain,
] as const;
export type InboxFilterParam = (typeof INBOX_FILTERS)[number];

const AGENT_ID_MAX = 200;

/** The Agents screen is the app's home; the others sit one segment below it. */
export function mailboxPath(slug: string, screen: MailboxScreen): string {
  const base = appPagePath(slug, MAILBOX_APP_ID);
  if (screen === MAILBOX_SCREEN.agents) return base;
  return `${base}/${screen}`;
}

function readMessageParam(params: URLSearchParams, param: MailboxParam): string | null {
  const parsed = messageIdSchema.safeParse(params.get(param));
  return parsed.success ? parsed.data : null;
}

export function readMessageId(params: URLSearchParams): string | null {
  return readMessageParam(params, MAILBOX_PARAMS.message);
}

export function readSentId(params: URLSearchParams): string | null {
  return readMessageParam(params, MAILBOX_PARAMS.sent);
}

export interface InboxFilters {
  readonly agent: string | null;
  readonly address: string | null;
  readonly domain: string | null;
}

function readAgent(params: URLSearchParams): string | null {
  const value = params.get(MAILBOX_PARAMS.agent);
  if (value === null || value === "" || value.length > AGENT_ID_MAX) return null;
  return value;
}

/** The filters as the URL spells them; a value of the wrong shape is ignored. */
export function readInboxFilters(params: URLSearchParams): InboxFilters {
  const address = idSchema.safeParse(params.get(MAILBOX_PARAMS.address));
  const domain = domainNameSchema.safeParse(params.get(MAILBOX_PARAMS.domain));
  return {
    agent: readAgent(params),
    address: address.success ? address.data : null,
    domain: domain.success ? domain.data : null,
  };
}
