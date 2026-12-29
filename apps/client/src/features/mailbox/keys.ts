import { createQueryKeyFactory } from "@anbase/query";

export const mailboxKeys = createQueryKeyFactory("mailbox");

export const MAILBOX_READS = {
  domains: "domains",
  addresses: "addresses",
  messages: "messages",
  message: "message",
  extract: "extract",
  sent: "sent",
  sentMessage: "sentMessage",
} as const;
export type MailboxRead = (typeof MAILBOX_READS)[keyof typeof MAILBOX_READS];

/** The page prefetches the lists under these same keys, so `id` is null for a list. */
export function mailboxReadKey(workspaceId: string, read: MailboxRead, id: string | null = null) {
  return mailboxKeys.list({ workspaceId, read, id });
}
