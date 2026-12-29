import { describe, expect, test } from "bun:test";
import type { HostDbExecutor } from "@khizana/db/host";
import { member, organization, user } from "@khizana/db/schemas";
import { inRolledBackTransaction } from "../../shared/testing/host-database";
import { NO_LINKED_TELEGRAM_CHATS } from "../core/linked-telegram-chats";
import { createMemoryTelegramChats } from "../testing/memory-telegram-chats";
import { createBetterAuthRecipients } from "./better-auth-recipients";

interface Person {
  readonly name: string;
  readonly role: string;
  readonly verified: boolean;
}

async function insertWorkspace(exec: HostDbExecutor): Promise<string> {
  const id = crypto.randomUUID();
  await exec.insert(organization).values({ id, name: id, slug: `ws-${id}`, createdAt: new Date() });
  return id;
}

async function join(exec: HostDbExecutor, workspaceId: string, person: Person): Promise<string> {
  const id = crypto.randomUUID();
  await exec.insert(user).values({
    id,
    name: person.name,
    email: `${id}@example.test`,
    emailVerified: person.verified,
  });
  await exec.insert(member).values({
    id: crypto.randomUUID(),
    organizationId: workspaceId,
    userId: id,
    role: person.role,
    createdAt: new Date(),
  });
  return id;
}

describe("better-auth recipient directory", () => {
  test("returns members with their highest known role and a verified address only", async () => {
    await inRolledBackTransaction(async (exec) => {
      const ws = await insertWorkspace(exec);
      const owner = await join(exec, ws, { name: "Olive", role: "owner", verified: true });
      const multi = await join(exec, ws, { name: "  ", role: "viewer,editor", verified: false });
      await join(exec, ws, { name: "Unknown", role: "member", verified: true });

      const directory = createBetterAuthRecipients(exec, NO_LINKED_TELEGRAM_CHATS);
      const recipients = await directory.members(ws, {});
      const byId = new Map(recipients.map((recipient) => [recipient.userId, recipient]));

      expect(recipients).toHaveLength(2);
      expect(byId.get(owner)).toEqual({
        userId: owner,
        name: "Olive",
        role: "owner",
        addresses: { email: `${owner}@example.test` },
      });
      expect(byId.get(multi)).toMatchObject({
        name: `${multi}@example.test`,
        role: "editor",
        addresses: {},
      });
    });
  });

  test("filters by user id and never returns a member of another workspace", async () => {
    await inRolledBackTransaction(async (exec) => {
      const a = await insertWorkspace(exec);
      const b = await insertWorkspace(exec);
      const inA = await join(exec, a, { name: "A", role: "editor", verified: true });
      const inB = await join(exec, b, { name: "B", role: "owner", verified: true });
      const directory = createBetterAuthRecipients(exec, NO_LINKED_TELEGRAM_CHATS);

      const found = await directory.members(a, { userIds: [inA, inB] });

      expect(found.map((recipient) => recipient.userId)).toEqual([inA]);
      expect(await directory.members(a, { userIds: [] })).toEqual([]);
    });
  });

  test("a member with a linked Telegram chat has it as their telegram address", async () => {
    await inRolledBackTransaction(async (exec) => {
      const ws = await insertWorkspace(exec);
      const linked = await join(exec, ws, { name: "Lin", role: "editor", verified: true });
      const unlinked = await join(exec, ws, { name: "Una", role: "viewer", verified: false });
      const chats = createMemoryTelegramChats({ [linked]: "4242", "not-a-member": "999" });

      const recipients = await createBetterAuthRecipients(exec, chats).members(ws, {});
      const byId = new Map(recipients.map((recipient) => [recipient.userId, recipient]));

      expect(byId.get(linked)?.addresses).toEqual({
        email: `${linked}@example.test`,
        telegram: "4242",
      });
      expect(byId.get(unlinked)?.addresses.telegram).toBeUndefined();
      expect(byId.get(unlinked)?.addresses.email).toBeUndefined();
    });
  });
});
