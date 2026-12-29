import { describe, expect, test } from "bun:test";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  RateLimitedError,
  UnprocessableError,
} from "@anbase/errors";
import {
  APP_RECORD_LIMITS,
  type AppRecordWrite,
  type AppResolveContext,
  createGrantView,
  HOST_SDK_VERSION,
  type HostPermission,
  type Job,
  type NotifyInput,
  PermissionNotGrantedError,
  RESOLVE_ACCESS,
  toCallable,
  validateMiniApp,
} from "@khizana/host-sdk";
import { z } from "zod";
import { PURGE_JOB } from "./jobs";
import { purgeExpiredMessages, purgeReleasedTags, receiveMessage } from "./messages";
import {
  COLLECTIONS,
  MAILBOX_AUDIT_VERBS,
  MAILBOX_EVENTS,
  MAILBOX_KINDS,
  messageKey,
} from "./model";
import * as specs from "./spec";
import { digestId, WORKSPACE } from "./store";
import { type Caller, createFakeHost, type MailContent, newInboundId } from "./testing/fake-host";

const OWNER: Caller = { workspaceId: "ws-1", actorId: "owner", source: "web", role: "owner" };
const EDITOR: Caller = { workspaceId: "ws-1", actorId: "editor", source: "web", role: "editor" };
const AGENT_A: Caller = { workspaceId: "ws-1", actorId: "access:a", source: "mcp", role: "editor" };
const AGENT_B: Caller = { workspaceId: "ws-1", actorId: "access:b", source: "mcp", role: "editor" };
const OUTSIDER: Caller = {
  workspaceId: "ws-2",
  actorId: "access:a",
  source: "mcp",
  role: "editor",
};
const DAY = 86_400_000;
const START = new Date("2026-11-23T09:00:00.000Z");

function mail(to: string, text: string, html = ""): MailContent {
  return { from: "noreply@example.com", to, subject: "Your code", text, html, attachments: [] };
}

async function setup() {
  const host = createFakeHost(START);
  await host.run(OWNER, specs.addDomainSpec, { name: "agent.example.test" });
  const { address } = await host.run(AGENT_A, specs.requestAddressSpec, { label: "Sign-ups" });
  const receive = (to: string, text: string, html = "", at = START) =>
    receiveMessage(
      host.contextFor(AGENT_A),
      { ...mail(to, text, html), id: newInboundId() },
      at,
      host.logger,
    );
  return { host, address, receive };
}

async function failing(): Promise<never> {
  throw new Error("down");
}

describe("mailbox", () => {
  test("passes host validation and renders every schema for MCP", () => {
    const { app } = createFakeHost(START);
    expect(validateMiniApp(app, HOST_SDK_VERSION, { validCron: () => true })).toEqual([]);
    const paramAt = new Map<string, string>();
    for (const { spec } of app.operations) {
      expect(() => z.toJSONSchema(spec.input, { io: "input" })).not.toThrow();
      expect(() => z.toJSONSchema(spec.output, { io: "output" })).not.toThrow();
      const segments = (spec.http?.path ?? "").split("/").filter(Boolean);
      segments.forEach((segment, index) => {
        if (!segment.startsWith(":")) return;
        const position = segments.slice(0, index).join("/");
        expect(paramAt.get(position) ?? segment).toBe(segment);
        paramAt.set(position, segment);
      });
    }
  });

  test("an agent requests an address, mail arrives and the code is extracted", async () => {
    const { host, address, receive } = await setup();
    expect(address.address).toBe(`inbox+${address.tag}@agent.example.test`);

    const html =
      "<style>.a{color:red}</style><a href='https://example.com/go?a=1&amp;b=2'>go</a> #123456";
    const stored = await receive(address.address, "Your code is 482913. Order #777888.", html);
    expect(stored.outcome).toBe("stored");
    const unknown = await receive("inbox+nobody@agent.example.test", "x");
    expect(unknown.outcome).toBe("unknown_address");

    const { messages } = await host.run(AGENT_A, specs.listMessagesSpec, { limit: 20 });
    expect(messages).toHaveLength(1);
    const [first] = messages;
    if (first === undefined) throw new Error("no message");
    const got = await host.run(AGENT_A, specs.getMessageSpec, { messageId: first.id });
    expect(got.body.untrusted).toBe(true);
    const extracted = await host.run(AGENT_A, specs.extractSpec, { messageId: first.id });
    expect(extracted.codes).toEqual(["482913"]);
    expect(extracted.links).toEqual(["https://example.com/go?a=1&b=2"]);

    const waited = await host.run(AGENT_A, specs.waitForMessageSpec, {
      since: new Date(START.getTime() - 1000).toISOString(),
      timeoutSeconds: 0,
    });
    expect(waited.timedOut).toBe(false);
    expect(host.events.map((event) => event.name).sort()).toEqual(
      [MAILBOX_EVENTS.addressRequested, MAILBOX_EVENTS.messageReceived].sort(),
    );
    expect(host.audits.map((audit) => audit.verb).sort()).toEqual([
      "added",
      MAILBOX_AUDIT_VERBS.received,
      "requested",
    ]);
  });

  test("one connection cannot see another's mail; the web shows members everything", async () => {
    const { host, address, receive } = await setup();
    await receive(address.address, "Code 111222");
    const [message] = (await host.run(AGENT_A, specs.listMessagesSpec, { limit: 20 })).messages;
    if (message === undefined) throw new Error("no message");

    expect((await host.run(AGENT_B, specs.listAddressesSpec, {})).addresses).toEqual([]);
    expect((await host.run(AGENT_B, specs.listMessagesSpec, { limit: 20 })).messages).toEqual([]);
    await expect(
      host.run(AGENT_B, specs.getMessageSpec, { messageId: message.id }),
    ).rejects.toBeInstanceOf(NotFoundError);

    expect((await host.run(EDITOR, specs.listAddressesSpec, {})).addresses).toHaveLength(1);
    await expect(
      host.run(EDITOR, specs.deleteMessageSpec, { messageId: message.id, confirm: true }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      host.run(OUTSIDER, specs.getMessageSpec, { messageId: message.id }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  test("an oversized body is stored truncated and fits the record limit", async () => {
    const { host, address, receive } = await setup();
    const text = '"é\n'.repeat(30_000);
    const html = "<p>é</p>".repeat(40_000);
    const stored = await receive(address.address, text, html);
    expect(stored.outcome).toBe("stored");
    if (stored.messageId === null) throw new Error("not stored");

    const got = await host.run(AGENT_A, specs.getMessageSpec, { messageId: stored.messageId });
    expect(got.message.truncated).toBe(true);
    const record = await host
      .recordsFor(AGENT_A)
      .get("workspace", COLLECTIONS.messages, stored.messageId);
    const bytes = new TextEncoder().encode(JSON.stringify(record?.data)).length;
    expect(bytes).toBeLessThanOrEqual(APP_RECORD_LIMITS.maxBytes);
  });

  test("list_messages is newest first across addresses and the limit keeps the newest", async () => {
    const { host, address, receive } = await setup();
    const second = await host.run(AGENT_A, specs.requestAddressSpec, { label: "Billing" });
    const [low, high] = [address, second.address].sort((a, b) => a.id.localeCompare(b.id));
    if (low === undefined || high === undefined) throw new Error("no addresses");
    const at = (seconds: number) => new Date(START.getTime() + seconds * 1000);
    await receive(high.address, "one", "", at(1));
    await receive(high.address, "two", "", at(2));
    await receive(low.address, "three", "", at(3));

    const newest = await host.run(AGENT_A, specs.listMessagesSpec, { limit: 1 });
    expect(newest.messages.map((message) => message.receivedAt)).toEqual([at(3).toISOString()]);
    const all = await host.run(AGENT_A, specs.listMessagesSpec, { limit: 10 });
    expect(all.messages.map((message) => message.receivedAt)).toEqual([
      at(3).toISOString(),
      at(2).toISOString(),
      at(1).toISOString(),
    ]);
  });

  test("retention purge removes old mail, even unparsable rows, and keeps fresh mail", async () => {
    const { host, address, receive } = await setup();
    const old = new Date(START.getTime() - 8 * DAY);
    await receive(address.address, "old 123456", "", old);
    await receive(address.address, "new 654321");
    await host.recordsFor(AGENT_A).put({
      scope: "workspace",
      collection: COLLECTIONS.messages,
      id: messageKey(address.id, old, "0123456789abcdef"),
      data: { broken: true },
    });

    const purged = await purgeExpiredMessages(host.recordsFor(AGENT_A), 7, START);
    expect(purged).toBe(2);
    const { messages } = await host.run(AGENT_A, specs.listMessagesSpec, { limit: 20 });
    expect(messages).toHaveLength(1);
  });

  test("a tag is unique, releasing deletes mail, and the default domain cannot be removed from under addresses", async () => {
    const { host, address, receive } = await setup();
    await receive(address.address, "Code 222333");

    await expect(
      host.run(AGENT_B, specs.requestAddressSpec, { label: "Clash", tag: address.tag }),
    ).rejects.toBeInstanceOf(ConflictError);
    await host.run(OWNER, specs.addDomainSpec, { name: "mail.example.test" });
    await expect(
      host.run(OWNER, specs.removeDomainSpec, { name: "agent.example.test", confirm: true }),
    ).rejects.toBeInstanceOf(ConflictError);

    const released = await host.run(AGENT_A, specs.releaseAddressSpec, {
      addressId: address.id,
      confirm: true,
    });
    expect(released).toEqual({ released: true, deletedMessages: 1 });
    expect((await receive(address.address, "Code 333444")).outcome).toBe("unknown_address");
    await expect(
      host.run(OWNER, specs.removeDomainSpec, { name: "agent.example.test", confirm: true }),
    ).rejects.toBeInstanceOf(ConflictError);
    await host.run(OWNER, specs.setDefaultDomainSpec, { name: "mail.example.test" });
    const removed = await host.run(OWNER, specs.removeDomainSpec, {
      name: "agent.example.test",
      confirm: true,
    });
    expect(removed.removed).toBe(true);
  });

  test("a released tag stays reserved for its owner until the retention purge", async () => {
    const { host, address, receive } = await setup();
    await host.run(AGENT_A, specs.releaseAddressSpec, { addressId: address.id, confirm: true });
    const takeOver = { label: "Take over", tag: address.tag };

    await expect(host.run(AGENT_B, specs.requestAddressSpec, takeOver)).rejects.toBeInstanceOf(
      ConflictError,
    );
    expect((await receive(address.address, "Code 555666")).outcome).toBe("unknown_address");
    const reclaimed = await host.run(AGENT_A, specs.requestAddressSpec, takeOver);
    expect(reclaimed.address.tag).toBe(address.tag);

    await host.run(AGENT_A, specs.releaseAddressSpec, {
      addressId: reclaimed.address.id,
      confirm: true,
    });
    const later = new Date(START.getTime() + 8 * DAY);
    expect(await purgeReleasedTags(host.recordsFor(AGENT_A), 7, later)).toBe(1);
    const taken = await host.run(AGENT_B, specs.requestAddressSpec, takeOver);
    expect(taken.address.tag).toBe(address.tag);
  });

  test("the tombstone purge leaves a tag its owner took back after the purge listed it", async () => {
    const { host, address } = await setup();
    await host.run(AGENT_A, specs.releaseAddressSpec, { addressId: address.id, confirm: true });
    const records = host.recordsFor(AGENT_A);
    const stale = await records.list(WORKSPACE, COLLECTIONS.addressClaims);
    const retake = { label: "Back", tag: address.tag };
    await host.run(AGENT_A, specs.requestAddressSpec, retake);

    const listedBefore = { ...records, list: async () => stale };
    const later = new Date(START.getTime() + 8 * DAY);
    expect(await purgeReleasedTags(listedBefore, 7, later)).toBe(0);
    await expect(host.run(AGENT_B, specs.requestAddressSpec, retake)).rejects.toBeInstanceOf(
      ConflictError,
    );
  });

  test("a released tag keeps its slot until purged, and an unreadable claim counts as taken", async () => {
    const { host, address } = await setup();
    const request = (caller: Caller, tag?: string) =>
      host.run(caller, specs.requestAddressSpec, { label: "More", tag });
    for (let index = 0; index < 9; index += 1) await request(AGENT_A);
    await host.run(AGENT_A, specs.releaseAddressSpec, { addressId: address.id, confirm: true });
    await expect(request(AGENT_A)).rejects.toBeInstanceOf(ConflictError);

    const later = new Date(START.getTime() + 8 * DAY);
    await purgeReleasedTags(host.recordsFor(AGENT_A), 7, later);
    await request(AGENT_A);

    const claimId = await digestId("agent.example.test:drifted");
    await host.recordsFor(AGENT_A).put({
      scope: WORKSPACE,
      collection: COLLECTIONS.addressClaims,
      id: claimId,
      data: { unexpected: true },
    });
    await expect(request(AGENT_B, "drifted")).rejects.toBeInstanceOf(ConflictError);
  });

  test("the scheduled purge deletes old mail and expired tags once, auditing counts only", async () => {
    const { host, address, receive } = await setup();
    await receive(address.address, "old 123456", "", new Date(START.getTime() - 8 * DAY));
    await receive(address.address, "new 654321");
    const second = await host.run(AGENT_A, specs.requestAddressSpec, { label: "Gone" });
    await host.run(AGENT_A, specs.releaseAddressSpec, {
      addressId: second.address.id,
      confirm: true,
    });
    const jobs: readonly Job<never, HostPermission>[] = host.app.jobs ?? [];
    const job = jobs.find((candidate) => candidate.spec.id === PURGE_JOB);
    if (job === undefined) throw new Error("no purge job");
    const jobCaller: Caller = { ...OWNER, actorId: "job", source: "job" };
    host.setNow(new Date(START.getTime() + DAY / 2));
    const before = host.audits.length;

    await job.handle(host.contextFor(jobCaller), {});
    await job.handle(host.contextFor(jobCaller), {});

    expect(host.audits.slice(before)).toEqual([
      {
        verb: MAILBOX_AUDIT_VERBS.purged,
        target: { kind: MAILBOX_KINDS.message, id: "all" },
        summary: { messages: 1, sent: 0, tags: 0 },
      },
    ]);
    host.setNow(new Date(START.getTime() + 8 * DAY));
    await job.handle(host.contextFor(jobCaller), {});
    expect(host.audits.at(-1)?.summary).toEqual({ messages: 1, sent: 0, tags: 1 });
  });

  test("only an owner clears a reserved tag, and only once it is released", async () => {
    const { host, address } = await setup();
    const clear = (caller: Caller) =>
      host.run(caller, specs.clearReservedTagSpec, {
        name: address.domain,
        tag: address.tag,
        confirm: true,
      });
    await expect(clear(OWNER)).rejects.toBeInstanceOf(ConflictError);
    await host.run(AGENT_A, specs.releaseAddressSpec, { addressId: address.id, confirm: true });
    await expect(clear(EDITOR)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(clear(AGENT_A)).rejects.toBeInstanceOf(ForbiddenError);

    expect(await clear(OWNER)).toEqual({ cleared: true });
    expect(host.audits.at(-1)).toEqual({
      verb: MAILBOX_AUDIT_VERBS.clearedReservedTag,
      target: { kind: MAILBOX_KINDS.domain, id: address.domain },
    });
    expect(await clear(OWNER)).toEqual({ cleared: false });
    const taken = await host.run(AGENT_B, specs.requestAddressSpec, {
      label: "Mine now",
      tag: address.tag,
    });
    expect(taken.address.tag).toBe(address.tag);
  });

  test("received mail notifies owners by address only, one key per address per window", async () => {
    const { host, address } = await setup();
    const sent: NotifyInput[] = [];
    const base = host.contextFor(AGENT_A);
    const ctx = {
      ...base,
      permissions: createGrantView(["records.write", "events.publish", "notify.send"]),
      ports: {
        ...base.ports,
        "notify.send": {
          async send(input: NotifyInput) {
            sent.push(input);
            return { notified: 1 };
          },
        },
      },
    };
    const secret = mail(address.address, "Your code is 482913", "<a href='https://x.test/l'>l</a>");
    await receiveMessage(ctx, { ...secret, id: newInboundId() }, START, host.logger);
    await receiveMessage(
      ctx,
      { ...secret, id: newInboundId() },
      new Date(START.getTime() + 60_000),
      host.logger,
    );
    await receiveMessage(
      ctx,
      { ...secret, id: newInboundId() },
      new Date(START.getTime() + 11 * 60_000),
      host.logger,
    );

    expect(sent).toHaveLength(3);
    const [first, second, third] = sent;
    expect(first?.category).toBe("agent_activity");
    expect(first?.key).toBe(second?.key);
    expect(third?.key).not.toBe(first?.key);
    const shown = JSON.stringify(sent.map(({ title, body }) => ({ title, body })));
    for (const leak of ["482913", "Your code", "noreply@example.com", "x.test"]) {
      expect(shown).not.toContain(leak);
    }
    expect(first?.body).toContain(address.address);
  });

  test("a message reference resolves only for its connection and web members, without content", async () => {
    const { host, address, receive } = await setup();
    const stored = await receive(address.address, "Code 777888");
    if (stored.messageId === null) throw new Error("not stored");
    const resolver = host.app.resolver;
    if (resolver === null) throw new Error("no resolver");
    const ref = { app: "mailbox", kind: MAILBOX_KINDS.message, id: stored.messageId };
    const resolveCtx = (caller: Caller, kind: "user" | "mcp_client"): AppResolveContext => ({
      workspaceId: caller.workspaceId,
      actor: { kind, id: caller.actorId, userId: null, label: caller.actorId },
      role: caller.role,
      requestId: "request-1",
      records: host.recordsFor(caller),
    });
    const resolveAs = async (caller: Caller, kind: "user" | "mcp_client") => {
      const [result] = await resolver.resolve(resolveCtx(caller, kind), [ref]);
      return result;
    };

    expect((await resolveAs(AGENT_B, "mcp_client"))?.access).toBe(RESOLVE_ACCESS.notFound);
    expect((await resolveAs(OUTSIDER, "mcp_client"))?.access).toBe(RESOLVE_ACCESS.notFound);
    expect((await resolveAs(EDITOR, "user"))?.access).toBe(RESOLVE_ACCESS.granted);
    const own = await resolveAs(AGENT_A, "mcp_client");
    if (own?.access !== RESOLVE_ACCESS.granted) throw new Error("own message hidden");
    expect(JSON.stringify(own.card)).not.toMatch(/777888|Your code|noreply/);
    const pasted = `https://khizana.example.test${own.card.href}`;
    const matched = await resolver.match?.(resolveCtx(EDITOR, "user"), pasted);
    expect(matched).toEqual(ref);
  });

  test("mail delivered as the system actor is stored, audited and notified; refused mail is not", async () => {
    const { host, address } = await setup();
    const delivered = await host.deliver(OWNER.workspaceId, mail(address.address, "Code 246810"));
    expect(delivered).toEqual({ outcome: "stored" });
    const [message] = (await host.run(AGENT_A, specs.listMessagesSpec, { limit: 20 })).messages;
    if (message === undefined) throw new Error("not stored");
    expect(host.audits.at(-1)).toEqual({
      verb: MAILBOX_AUDIT_VERBS.received,
      target: { kind: MAILBOX_KINDS.message, id: message.id },
      summary: { outcome: "stored" },
    });
    expect(host.notices).toHaveLength(1);
    expect(host.notices[0]?.body).toContain(address.address);
    expect(JSON.stringify(host.notices)).not.toContain("246810");

    const seen = { audits: host.audits.length, events: host.events.length };
    const retried = await host.deliver(OWNER.workspaceId, mail(address.address, "Code 246810"));
    expect(retried).toEqual({ outcome: "stored" });
    const afterRetry = await host.run(AGENT_A, specs.listMessagesSpec, { limit: 20 });
    expect(afterRetry.messages).toHaveLength(1);
    expect({ audits: host.audits.length, events: host.events.length }).toEqual(seen);
    expect(host.notices).toHaveLength(1);

    const base = host.contextFor(AGENT_A);
    const broken = {
      ...base,
      audit: { record: failing },
      ports: {
        ...base.ports,
        "events.publish": { publish: failing },
        "notify.send": { send: failing },
      },
    };
    const fresh = { ...mail(address.address, "Code 999000"), id: newInboundId() };
    const survived = await receiveMessage(broken, fresh, START, host.logger);
    expect(survived.outcome).toBe("stored");
    const afterFailure = await host.run(AGENT_A, specs.listMessagesSpec, { limit: 20 });
    expect(afterFailure.messages).toHaveLength(2);

    const unknown = mail("inbox+nobody@agent.example.test", "x");
    expect(await host.deliver(OWNER.workspaceId, unknown)).toEqual({ outcome: "unknown_address" });
    const elsewhere = mail(address.address, "x");
    expect(await host.deliver(OUTSIDER.workspaceId, elsewhere)).toEqual({
      outcome: "unknown_address",
    });
    await host.run(AGENT_A, specs.releaseAddressSpec, { addressId: address.id, confirm: true });
    const released = mail(address.address, "Code 135791");
    expect(await host.deliver(OWNER.workspaceId, released)).toEqual({
      outcome: "unknown_address",
    });
    expect(host.notices).toHaveLength(1);
  });

  test("send_message goes out from an owned address only and keeps a copy its connection sees", async () => {
    const { host, address } = await setup();
    const send = (caller: Caller, extra: { text?: string } = { text: "Body 13579" }) =>
      host.run(caller, specs.sendMessageSpec, {
        fromAddressId: address.id,
        to: ["a@example.com", "x@rejected.test"],
        cc: ["c@example.com"],
        subject: "Hello",
        ...extra,
      });

    const result = await send(AGENT_A);
    expect(result.rejected).toEqual(["x@rejected.test"]);
    expect(result.accepted).toEqual(["a@example.com", "c@example.com"]);
    expect(host.sends.map(({ message, options }) => ({ message, options }))).toEqual([
      {
        message: {
          from: { address: address.address, name: "Sign-ups" },
          to: ["a@example.com", "x@rejected.test"],
          cc: ["c@example.com"],
          subject: "Hello",
          text: "Body 13579",
        },
        options: { perHourLimit: 20 },
      },
    ]);
    if (result.id === null) throw new Error("no copy kept");
    const listed = await host.run(AGENT_A, specs.listSentMessagesSpec, { limit: 20 });
    expect(listed.messages.map((message) => message.id)).toEqual([result.id]);
    expect(JSON.stringify(listed)).not.toContain("13579");
    const got = await host.run(AGENT_A, specs.getSentMessageSpec, { messageId: result.id });
    expect(got.body).toEqual({ untrusted: false, text: "Body 13579", html: "" });
    expect(host.audits.at(-1)).toEqual({
      verb: MAILBOX_AUDIT_VERBS.sent,
      target: { kind: MAILBOX_KINDS.sentMessage, id: result.id },
      summary: { recipients: 3, accepted: 2, rejected: 1, kept: true },
    });

    expect((await host.run(AGENT_B, specs.listSentMessagesSpec, { limit: 20 })).messages).toEqual(
      [],
    );
    await expect(
      host.run(AGENT_B, specs.getSentMessageSpec, { messageId: result.id }),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(send(AGENT_B)).rejects.toBeInstanceOf(NotFoundError);
    await expect(send(EDITOR)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(send({ ...AGENT_A, grants: ["records.write"] })).rejects.toBeInstanceOf(
      PermissionNotGrantedError,
    );
    await expect(send(AGENT_A, {})).rejects.toBeInstanceOf(UnprocessableError);
    await expect(send({ ...AGENT_A, settings: { sendQuotaPerHour: 1 } })).rejects.toBeInstanceOf(
      RateLimitedError,
    );
    const crowd = Array.from({ length: 6 }, (_, index) => `r${index}@example.com`);
    const tooMany = { fromAddressId: address.id, to: crowd, cc: crowd, subject: "x", text: "y" };
    await expect(host.run(AGENT_A, specs.sendMessageSpec, tooMany)).rejects.toBeInstanceOf(
      UnprocessableError,
    );
    const injected = { label: "Ops\r\nBcc: x@evil.test" };
    expect(specs.requestAddressSpec.input.safeParse(injected).success).toBe(false);
    expect(host.sends).toHaveLength(1);
  });

  test("a send the port accepted succeeds even when the copy, audit and notice all fail", async () => {
    const { host, address } = await setup();
    const base = host.contextFor(AGENT_A);
    const records = host.recordsFor(AGENT_A);
    const ctx = {
      ...base,
      audit: { record: failing },
      ports: {
        ...base.ports,
        "notify.send": { send: failing },
        "records.write": {
          ...records,
          put: (input: AppRecordWrite) =>
            input.collection === COLLECTIONS.sent ? failing() : records.put(input),
        },
      },
    };
    const operation = host.app.operations.find(({ spec }) => spec.id === specs.sendMessageSpec.id);
    if (operation === undefined) throw new Error("no send_message");
    const input = specs.sendMessageSpec.input.parse({
      fromAddressId: address.id,
      to: ["a@example.com"],
      subject: "Hi",
      text: "Body",
    });

    const output = await toCallable(operation).handle(ctx, input);

    expect(specs.sendMessageSpec.output.parse(output)).toMatchObject({
      id: null,
      accepted: ["a@example.com"],
    });
    expect(host.sends).toHaveLength(1);
    expect((await host.run(AGENT_A, specs.listSentMessagesSpec, { limit: 20 })).messages).toEqual(
      [],
    );
  });

  test("domains are claimed, checked and released through the host, with readiness from it", async () => {
    const host = createFakeHost(START);
    const name = "agent.example.test";
    const ungranted: Caller = { ...OWNER, grants: ["records.write"] };
    await expect(host.run(ungranted, specs.addDomainSpec, { name })).rejects.toBeInstanceOf(
      PermissionNotGrantedError,
    );
    const added = await host.run(OWNER, specs.addDomainSpec, { name });
    expect(added.domain).toMatchObject({
      isDefault: true,
      verification: "pending",
      checkedAt: null,
    });
    await expect(
      host.run(OWNER, specs.addDomainSpec, { name: "other.example.com" }),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(host.run(EDITOR, specs.checkDomainSpec, { name })).rejects.toBeInstanceOf(
      ForbiddenError,
    );

    const checked = await host.run(OWNER, specs.checkDomainSpec, { name });
    expect(checked.domain).toMatchObject({ verification: "verified", inboundReady: true });
    const listed = await host.run(AGENT_A, specs.listDomainsSpec, {});
    expect(listed.domains).toEqual([
      {
        name,
        addedAt: START.toISOString(),
        isDefault: true,
        verification: "verified",
        inboundReady: true,
        sendingReady: true,
        checkedAt: START.toISOString(),
      },
    ]);

    const items = [
      { name: "mail.example.test", isDefault: false },
      { name: "nope.example.com", isDefault: false },
    ];
    const refused = host.run(OWNER, specs.importDomainsSpec, { items });
    await expect(refused).rejects.toMatchObject({ issues: [{ path: "items.1.name" }] });
    expect((await host.run(OWNER, specs.listDomainsSpec, {})).domains).toHaveLength(1);
    await host.run(OWNER, specs.removeDomainSpec, { name, confirm: true });

    const calls = host.domainCalls.filter((call) => call.op !== "list");
    expect(calls.map(({ op, name: called }) => `${op} ${called}`)).toEqual([
      `claim ${name}`,
      "claim other.example.com",
      `check ${name}`,
      "claim mail.example.test",
      "claim nope.example.com",
      "release mail.example.test",
      `release ${name}`,
    ]);
  });

  test("the scheduled purge deletes sent copies past retention and keeps fresh ones", async () => {
    const { host, address } = await setup();
    const sendAt = async (at: Date) => {
      host.setNow(at);
      await host.run(AGENT_A, specs.sendMessageSpec, {
        fromAddressId: address.id,
        to: ["a@example.com"],
        subject: "Status",
        text: "ok",
      });
    };
    await sendAt(new Date(START.getTime() - 8 * DAY));
    await sendAt(START);
    const job = (host.app.jobs ?? []).find((candidate) => candidate.spec.id === PURGE_JOB);
    if (job === undefined) throw new Error("no purge job");
    const purge: Job<never, HostPermission> = job;

    await purge.handle(host.contextFor({ ...OWNER, actorId: "job", source: "job" }), {});

    expect(host.audits.at(-1)?.summary).toEqual({ messages: 0, sent: 1, tags: 0 });
    const { messages } = await host.run(AGENT_A, specs.listSentMessagesSpec, { limit: 20 });
    expect(messages.map((message) => message.sentAt)).toEqual([START.toISOString()]);
  });
});
