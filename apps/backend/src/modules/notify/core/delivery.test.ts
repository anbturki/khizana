import { describe, expect, test } from "bun:test";
import { LIST_UNSUBSCRIBE_HEADER } from "@anbase/email";
import { NOTIFY_RECIPIENT_KIND } from "@khizana/shared/host";
import type { PlatformRun } from "../../jobs/core/use-case-types";
import { TELEGRAM_CHANNEL as TELEGRAM } from "../adapters/telegram-sender";
import {
  APPS,
  createNotifyHarness,
  EDITOR_TELEGRAM_CHAT,
  type NotifyHarness,
  USERS,
  WEB_ORIGIN,
  WS,
} from "../testing/notify-harness";
import { DELIVERY_CODES } from "./delivery";

async function queuedRun(h: NotifyHarness, recipient: string): Promise<PlatformRun> {
  await h.notify.sendNotification(h.ctx(WS.a, USERS.owner), APPS.shared, {
    to: { kind: NOTIFY_RECIPIENT_KIND.users, userIds: [recipient] },
    title: "Your report is ready",
    body: "It covers last week.",
  });
  const run = h.runs.queued.at(-1);
  if (run === undefined) throw new Error("no run was queued");
  return {
    workspaceId: run.workspaceId,
    runId: "run-1",
    triggerId: run.triggerId,
    input: run.input,
    attempt: 1,
  };
}

const UNSUBSCRIBE_LINK = /href="([^"]+\/notifications\/unsubscribe\?token=[^"]+)"/;

function channelOf(input: unknown): unknown {
  return typeof input === "object" && input !== null && "channel" in input
    ? input.channel
    : undefined;
}

async function turnOnTelegram(h: NotifyHarness, userId: string): Promise<void> {
  await h.notify.setSetting(h.ctx(WS.a, userId), {
    app: APPS.shared,
    category: "all",
    channel: TELEGRAM,
    enabled: true,
  });
}

async function telegramRun(h: NotifyHarness, recipient: string): Promise<PlatformRun> {
  await queuedRun(h, recipient);
  const run = h.runs.queued.find((queued) => channelOf(queued.input) === TELEGRAM);
  if (run === undefined) throw new Error("no telegram run was queued");
  return {
    workspaceId: run.workspaceId,
    runId: "run-telegram",
    triggerId: run.triggerId,
    input: run.input,
    attempt: 1,
  };
}

describe("notify.deliver", () => {
  test("emails the recipient with the one-click unsubscribe link on the web origin", async () => {
    const h = createNotifyHarness();
    const run = await queuedRun(h, USERS.viewer);

    expect(await h.delivery.deliver(run)).toEqual({ status: "succeeded", errorCode: null });
    const [sent] = h.email.sent;
    expect(sent?.to).toBe(`${USERS.viewer}@example.test`);
    expect(sent?.subject).toBe("Your report is ready");
    expect(sent?.headers?.[LIST_UNSUBSCRIBE_HEADER]).toStartWith(
      `<${WEB_ORIGIN}/notifications/unsubscribe?token=`,
    );
  });

  test("the link in the email unsubscribes that member from that app's email", async () => {
    const h = createNotifyHarness();
    await h.delivery.deliver(await queuedRun(h, USERS.viewer));
    const header = h.email.sent[0]?.headers?.[LIST_UNSUBSCRIBE_HEADER] ?? "";
    const token = new URL(header.slice(1, -1)).searchParams.get("token") ?? "";

    await h.notify.unsubscribe({ token, requestId: "req-one-click" });

    const settings = await h.notify.listSettings(h.ctx(WS.a, USERS.viewer));
    expect(settings).toContainEqual({
      app: APPS.shared,
      category: "all",
      channel: "email",
      enabled: false,
    });
  });

  test("email turned off after the send is skipped and nothing is sent", async () => {
    const h = createNotifyHarness();
    const run = await queuedRun(h, USERS.viewer);
    await h.notify.setSetting(h.ctx(WS.a, USERS.viewer), {
      app: APPS.shared,
      category: "all",
      channel: "email",
      enabled: false,
    });

    expect(await h.delivery.deliver(run)).toEqual({
      status: "skipped",
      errorCode: DELIVERY_CODES.channelOff,
    });
    expect(h.email.sent).toEqual([]);
  });

  test("a member who left, or lost access to the app, is skipped", async () => {
    const h = createNotifyHarness();
    const left = await queuedRun(h, USERS.viewer);
    const demoted = await queuedRun(h, USERS.editor);
    h.recipients.remove(WS.a, USERS.viewer);
    h.apps.set(WS.a, APPS.shared, { name: "Fixture", audience: "owners_only" });

    expect((await h.delivery.deliver(left)).errorCode).toBe(DELIVERY_CODES.notMember);
    expect((await h.delivery.deliver(demoted)).errorCode).toBe(DELIVERY_CODES.appUnavailable);
    expect(h.email.sent).toEqual([]);
  });

  test("an unverified address is skipped, a bounce fails, a provider outage throws", async () => {
    const h = createNotifyHarness();
    const unverified = await queuedRun(h, USERS.unverified);
    const bounced = await queuedRun(h, USERS.viewer);
    const outage = await queuedRun(h, USERS.editor);

    expect((await h.delivery.deliver(unverified)).errorCode).toBe(DELIVERY_CODES.noAddress);
    h.email.rejectNext();
    expect(await h.delivery.deliver(bounced)).toEqual({
      status: "failed",
      errorCode: DELIVERY_CODES.rejected,
    });
    h.email.failNext();
    await expect(h.delivery.deliver(outage)).rejects.toThrow();
  });

  test("a run whose input is not a delivery fails without retrying", async () => {
    const h = createNotifyHarness();
    const run: PlatformRun = {
      workspaceId: WS.a,
      runId: "r",
      triggerId: "t",
      input: { x: 1 },
      attempt: 1,
    };
    expect(await h.delivery.deliver(run)).toEqual({
      status: "failed",
      errorCode: DELIVERY_CODES.invalidInput,
    });
  });
});

describe("notify.deliver on telegram", () => {
  test("telegram is off until the member turns it on, so no telegram run is queued", async () => {
    const h = createNotifyHarness();
    await queuedRun(h, USERS.editor);

    expect(h.runs.queued.map((run) => channelOf(run.input))).toEqual(["email"]);
  });

  test("a linked member who turned it on gets the message in their chat", async () => {
    const h = createNotifyHarness();
    await turnOnTelegram(h, USERS.editor);
    const run = await telegramRun(h, USERS.editor);

    expect(await h.delivery.deliver(run)).toEqual({ status: "succeeded", errorCode: null });
    const [request] = h.telegram.requests;
    expect(request?.body.chat_id).toBe(EDITOR_TELEGRAM_CHAT);
    expect(request?.body.text).toContain("<b>Your report is ready</b>");
    expect(request?.body.text).toContain(`${WEB_ORIGIN}/notifications/unsubscribe?token=`);
  });

  test("the stop link in the message turns off that app's telegram only", async () => {
    const h = createNotifyHarness();
    await turnOnTelegram(h, USERS.editor);
    await h.delivery.deliver(await telegramRun(h, USERS.editor));
    const link = UNSUBSCRIBE_LINK.exec(h.telegram.requests[0]?.body.text ?? "")?.[1] ?? "";
    const token = new URL(link).searchParams.get("token") ?? "";

    await h.notify.unsubscribe({ token, requestId: "req-telegram-stop" });

    const settings = await h.notify.listSettings(h.ctx(WS.a, USERS.editor));
    expect(settings).toContainEqual({
      app: APPS.shared,
      category: "all",
      channel: TELEGRAM,
      enabled: false,
    });
    expect(settings).toContainEqual({
      app: APPS.shared,
      category: "all",
      channel: "email",
      enabled: true,
    });
  });

  test("a member with no linked chat is skipped as no_address", async () => {
    const h = createNotifyHarness();
    await turnOnTelegram(h, USERS.viewer);

    const outcome = await h.delivery.deliver(await telegramRun(h, USERS.viewer));

    expect(outcome).toEqual({ status: "skipped", errorCode: DELIVERY_CODES.noAddress });
    expect(h.telegram.requests).toEqual([]);
  });

  test("a blocked bot fails the run for good; an outage throws for a retry", async () => {
    const h = createNotifyHarness();
    await turnOnTelegram(h, USERS.editor);
    const blocked = await telegramRun(h, USERS.editor);

    h.telegram.rejectNext();
    expect(await h.delivery.deliver(blocked)).toEqual({
      status: "failed",
      errorCode: DELIVERY_CODES.rejected,
    });
    h.telegram.failNext();
    await expect(h.delivery.deliver(blocked)).rejects.toThrow();
  });
});
