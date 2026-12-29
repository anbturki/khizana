import { createOperationClient } from "@khizana/host-sdk";
import {
  addDomainSpec,
  checkDomainSpec,
  deleteMessageSpec,
  deleteSentMessageSpec,
  extractSpec,
  getMessageSpec,
  getSentMessageSpec,
  listAddressesSpec,
  listDomainsSpec,
  listMessagesSpec,
  listSentMessagesSpec,
  MAILBOX_APP_ID,
  MAILBOX_LIMITS,
  releaseAddressSpec,
  removeDomainSpec,
  sendMessageSpec,
  setDefaultDomainSpec,
} from "@khizana/mini-app-mailbox";
import type { z } from "zod";
import { fetchOperation, wrapOperation as wrap } from "@/lib/operation-fetch";

export type DomainList = z.output<typeof listDomainsSpec.output>;
export type DomainItem = DomainList["domains"][number];
export type CheckedDomain = z.output<typeof checkDomainSpec.output>;
export type AddressList = z.output<typeof listAddressesSpec.output>;
export type AddressItem = AddressList["addresses"][number];
export type MessageList = z.output<typeof listMessagesSpec.output>;
export type MessageItem = MessageList["messages"][number];
export type MessageDetail = z.output<typeof getMessageSpec.output>;
export type Extracted = z.output<typeof extractSpec.output>;
export type SentList = z.output<typeof listSentMessagesSpec.output>;
export type SentItem = SentList["messages"][number];
export type SentDetail = z.output<typeof getSentMessageSpec.output>;
export type SendResult = z.output<typeof sendMessageSpec.output>;

export type AddDomainInput = z.input<typeof addDomainSpec.input>;
export type SendInput = z.input<typeof sendMessageSpec.input>;

export function mailboxApi(workspaceId: string) {
  const call = createOperationClient(fetchOperation, workspaceId, MAILBOX_APP_ID);
  return {
    domains: () => wrap(call(listDomainsSpec, {})),
    addDomain: (input: AddDomainInput) => wrap(call(addDomainSpec, input)),
    checkDomain: (name: string) => wrap(call(checkDomainSpec, { name })),
    setDefaultDomain: (name: string) => wrap(call(setDefaultDomainSpec, { name })),
    removeDomain: (name: string) => wrap(call(removeDomainSpec, { name, confirm: true })),
    addresses: () => wrap(call(listAddressesSpec, {})),
    releaseAddress: (addressId: string) =>
      wrap(call(releaseAddressSpec, { addressId, confirm: true })),
    messages: (addressId: string | null) =>
      wrap(
        call(listMessagesSpec, {
          addressId: addressId ?? undefined,
          limit: MAILBOX_LIMITS.messagesMax,
        }),
      ),
    message: (messageId: string) => wrap(call(getMessageSpec, { messageId })),
    extract: (messageId: string) => wrap(call(extractSpec, { messageId })),
    deleteMessage: (messageId: string) =>
      wrap(call(deleteMessageSpec, { messageId, confirm: true })),
    sent: () => wrap(call(listSentMessagesSpec, { limit: MAILBOX_LIMITS.messagesMax })),
    sentMessage: (messageId: string) => wrap(call(getSentMessageSpec, { messageId })),
    send: (input: SendInput) => wrap(call(sendMessageSpec, input)),
    deleteSent: (messageId: string) =>
      wrap(call(deleteSentMessageSpec, { messageId, confirm: true })),
  };
}

export type MailboxApi = ReturnType<typeof mailboxApi>;
