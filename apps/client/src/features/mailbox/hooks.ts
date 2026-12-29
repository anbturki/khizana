"use client";

import { useWorkspace } from "@/features/workspaces/workspace-context";
import type { ContractResponse } from "@/lib/contract-fetch";
import { useApiMutation, useApiQuery } from "@/lib/query";
import {
  type AddDomainInput,
  type AddressList,
  type DomainList,
  type Extracted,
  type MailboxApi,
  type MessageDetail,
  type MessageList,
  mailboxApi,
  type SendInput,
  type SentDetail,
  type SentList,
} from "./api";
import { MAILBOX_READS, type MailboxRead, mailboxKeys, mailboxReadKey } from "./keys";

const INBOX_REFRESH_MS = 15_000;

type Read<T> = (api: MailboxApi) => Promise<ContractResponse<T>>;

interface ReadOptions {
  readonly id?: string | null;
  readonly refetchInterval?: number;
}

function useMailboxRead<T>(read: MailboxRead, fetch: Read<T>, options: ReadOptions = {}) {
  const { workspace } = useWorkspace();
  return useApiQuery<T>({
    queryKey: mailboxReadKey(workspace.id, read, options.id ?? null),
    queryFn: () => fetch(mailboxApi(workspace.id)),
    refetchInterval: options.refetchInterval,
  });
}

export const useDomains = () =>
  useMailboxRead<DomainList>(MAILBOX_READS.domains, (api) => api.domains());

export const useAddresses = () =>
  useMailboxRead<AddressList>(MAILBOX_READS.addresses, (api) => api.addresses());

export const useMessages = (addressId: string | null) =>
  useMailboxRead<MessageList>(MAILBOX_READS.messages, (api) => api.messages(addressId), {
    id: addressId,
    refetchInterval: INBOX_REFRESH_MS,
  });

export const useMessage = (messageId: string) =>
  useMailboxRead<MessageDetail>(MAILBOX_READS.message, (api) => api.message(messageId), {
    id: messageId,
  });

export const useExtracted = (messageId: string) =>
  useMailboxRead<Extracted>(MAILBOX_READS.extract, (api) => api.extract(messageId), {
    id: messageId,
  });

export const useSentMessages = () =>
  useMailboxRead<SentList>(MAILBOX_READS.sent, (api) => api.sent(), {
    refetchInterval: INBOX_REFRESH_MS,
  });

export const useSentMessage = (messageId: string) =>
  useMailboxRead<SentDetail>(MAILBOX_READS.sentMessage, (api) => api.sentMessage(messageId), {
    id: messageId,
  });

function useMailboxWrite<T, V>(
  write: (api: MailboxApi, variables: V) => Promise<ContractResponse<T>>,
) {
  const { workspace } = useWorkspace();
  return useApiMutation<T, V>({
    mutationFn: (variables) => write(mailboxApi(workspace.id), variables),
    invalidateKeys: [mailboxKeys.all],
  });
}

export const useAddDomain = () =>
  useMailboxWrite((api, input: AddDomainInput) => api.addDomain(input));
export const useCheckDomain = () => useMailboxWrite((api, name: string) => api.checkDomain(name));
export const useSetDefaultDomain = () =>
  useMailboxWrite((api, name: string) => api.setDefaultDomain(name));
export const useRemoveDomain = () => useMailboxWrite((api, name: string) => api.removeDomain(name));
export const useReleaseAddress = () =>
  useMailboxWrite((api, addressId: string) => api.releaseAddress(addressId));
export const useDeleteMessage = () =>
  useMailboxWrite((api, messageId: string) => api.deleteMessage(messageId));
export const useSendMessage = () => useMailboxWrite((api, input: SendInput) => api.send(input));
export const useDeleteSentMessage = () =>
  useMailboxWrite((api, messageId: string) => api.deleteSent(messageId));
