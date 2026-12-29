import {
  type ActorKind,
  type AppResolveContext,
  RESOLVE_ACCESS,
  type ReferenceCard,
  type ReferenceResolver,
  type ResolveResult,
  type ResourceRef,
} from "@khizana/host-sdk";
import {
  addressOf,
  addressSchema,
  COLLECTIONS,
  MAILBOX_KINDS,
  MESSAGE_ID_PATTERN,
  MESSAGE_ID_SOURCE,
  messageSchema,
} from "./model";
import { readAs, WORKSPACE } from "./store";

const MEMBER_SESSION = "user" satisfies ActorKind;
const receivedSchema = messageSchema.pick({ receivedAt: true });

export function messageHref(appId: string, messageId: string): `/${string}` {
  return `/a/${appId}/inbox?message=${messageId}`;
}

export function messagePathPattern(appId: string): string {
  return `^(?:https?://[^/?#]+)?/a/${appId}/inbox\\?message=(${MESSAGE_ID_SOURCE})$`;
}

/**
 * The same rule as get_message: a member signed in to the web sees every address, any other caller
 * only its own connection's. The card names the address and the time, never the sender or subject.
 */
async function messageCard(
  appId: string,
  ctx: AppResolveContext,
  messageId: string,
): Promise<ReferenceCard | null> {
  if (!MESSAGE_ID_PATTERN.test(messageId)) return null;
  const [addressId = ""] = messageId.split(".");
  const addressRecord = await ctx.records.get(WORKSPACE, COLLECTIONS.addresses, addressId);
  const address = addressRecord === null ? null : readAs(addressSchema, addressRecord.data);
  if (address === null) return null;
  const seesAll = ctx.actor.kind === MEMBER_SESSION;
  if (!seesAll && address.ownerActorId !== ctx.actor.id) return null;
  const messageRecord = await ctx.records.get(WORKSPACE, COLLECTIONS.messages, messageId);
  const message = messageRecord === null ? null : readAs(receivedSchema, messageRecord.data);
  if (message === null) return null;
  return {
    title: `Mail to ${addressOf(address)}`,
    iconKey: MAILBOX_KINDS.message,
    href: messageHref(appId, messageId),
    updatedAt: message.receivedAt,
  };
}

async function resolveOne(
  appId: string,
  ctx: AppResolveContext,
  ref: ResourceRef,
): Promise<ResolveResult> {
  const isMessage = ref.app === appId && ref.kind === MAILBOX_KINDS.message;
  const card = isMessage ? await messageCard(appId, ctx, ref.id) : null;
  if (card === null) return { ref, access: RESOLVE_ACCESS.notFound };
  return { ref, access: RESOLVE_ACCESS.granted, card };
}

/** Reads only the caller's workspace records, so an id from another workspace is not found. */
export function createMailboxResolver(appId: string): ReferenceResolver {
  const pattern = new RegExp(messagePathPattern(appId));
  return {
    async resolve(ctx, refs) {
      return Promise.all(refs.map((ref) => resolveOne(appId, ctx, ref)));
    },
    async match(_ctx, input) {
      const id = pattern.exec(input)?.[1];
      if (id === undefined) return null;
      return { app: appId, kind: MAILBOX_KINDS.message, id };
    },
  };
}
