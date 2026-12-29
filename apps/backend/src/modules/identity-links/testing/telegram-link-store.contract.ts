import { describe, expect, test } from "bun:test";
import type { LinkedTelegramChats } from "../application/linked-telegram-chats";
import type {
  LinkCode,
  TelegramLink,
  TelegramLinkRepository,
} from "../application/telegram-link-store";

export interface TelegramLinkStoreHarness {
  readonly links: TelegramLinkRepository;
  readonly linkedChats: LinkedTelegramChats;
  /** Two fresh users the adapter may write for. */
  users(): Promise<{ readonly alice: string; readonly bob: string }>;
}

export type WithTelegramLinkStore = (
  work: (harness: TelegramLinkStoreHarness) => Promise<void>,
) => Promise<void>;

const MINUTE_MS = 60_000;
const CONCURRENT_CONSUMES = 10;
const AT = new Date("2026-11-08T10:00:00.000Z");

function codeFor(userId: string, codeHash = crypto.randomUUID()): LinkCode {
  return {
    codeHash,
    userId,
    createdAt: AT,
    expiresAt: new Date(AT.getTime() + 10 * MINUTE_MS),
  };
}

function linkFor(userId: string, chatId: string): TelegramLink {
  return { userId, chatId, telegramUserId: chatId, username: "probe_user", linkedAt: AT };
}

export function describeTelegramLinkStoreContract(name: string, withStore: WithTelegramLinkStore) {
  describe(`${name} telegram link store contract`, () => {
    describe("codes", () => {
      test("a stored code reads back unconsumed", async () => {
        await withStore(async ({ links, users }) => {
          const { alice } = await users();
          const code = codeFor(alice);
          await links.replaceCode(code);
          expect(await links.findCode(code.codeHash)).toEqual({ ...code, consumedAt: null });
        });
      });

      test("a new code drops the member's earlier codes and leaves other members' alone", async () => {
        await withStore(async ({ links, users }) => {
          const { alice, bob } = await users();
          const first = codeFor(alice);
          const bobs = codeFor(bob);
          const second = codeFor(alice);
          await links.replaceCode(first);
          await links.replaceCode(bobs);
          await links.replaceCode(second);

          expect(await links.findCode(first.codeHash)).toBeNull();
          expect(await links.findCode(second.codeHash)).not.toBeNull();
          expect(await links.findCode(bobs.codeHash)).not.toBeNull();
        });
      });

      test("a code consumes once", async () => {
        await withStore(async ({ links, users }) => {
          const { alice } = await users();
          const code = codeFor(alice);
          await links.replaceCode(code);

          expect(await links.consumeCode(code.codeHash, AT)).toBe(true);
          expect(await links.consumeCode(code.codeHash, AT)).toBe(false);
          expect((await links.findCode(code.codeHash))?.consumedAt).toEqual(AT);
        });
      });

      test("of concurrent consumes exactly one wins", async () => {
        await withStore(async ({ links, users }) => {
          const { alice } = await users();
          const code = codeFor(alice);
          await links.replaceCode(code);

          const attempts = Array.from({ length: CONCURRENT_CONSUMES }, () =>
            links.consumeCode(code.codeHash, AT),
          );
          const won = (await Promise.all(attempts)).filter(Boolean);
          expect(won).toHaveLength(1);
        });
      });

      test("an unknown code does not consume", async () => {
        await withStore(async ({ links }) => {
          expect(await links.consumeCode("unknown", AT)).toBe(false);
          expect(await links.findCode("unknown")).toBeNull();
        });
      });
    });

    describe("links", () => {
      test("a saved link reads back by member and by chat", async () => {
        await withStore(async ({ links, linkedChats, users }) => {
          const { alice, bob } = await users();
          const link = linkFor(alice, "1001");
          await links.save(link);

          expect(await links.findByUser(alice)).toEqual(link);
          expect(await links.findByChat("1001")).toEqual(link);
          expect(await linkedChats.chatIdFor(alice)).toBe("1001");
          expect(await linkedChats.chatIdFor(bob)).toBeUndefined();
        });
      });

      test("saving again replaces the member's earlier chat", async () => {
        await withStore(async ({ links, linkedChats, users }) => {
          const { alice } = await users();
          await links.save(linkFor(alice, "1001"));
          await links.save(linkFor(alice, "1002"));

          expect(await links.findByChat("1001")).toBeNull();
          expect(await linkedChats.chatIdFor(alice)).toBe("1002");
        });
      });

      test("a chat links to one member only", async () => {
        await withStore(async ({ links, users }) => {
          const { alice, bob } = await users();
          await links.save(linkFor(alice, "1001"));
          await expect(links.save(linkFor(bob, "1001"))).rejects.toThrow();
        });
      });

      test("remove returns the removed link once, then null", async () => {
        await withStore(async ({ links, linkedChats, users }) => {
          const { alice } = await users();
          const link = linkFor(alice, "1001");
          await links.save(link);

          expect(await links.remove(alice)).toEqual(link);
          expect(await links.remove(alice)).toBeNull();
          expect(await linkedChats.chatIdFor(alice)).toBeUndefined();
        });
      });
    });
  });
}
