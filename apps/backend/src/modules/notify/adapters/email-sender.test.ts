import { describe, expect, test } from "bun:test";
import {
  LIST_UNSUBSCRIBE_HEADER,
  LIST_UNSUBSCRIBE_POST_HEADER,
  LIST_UNSUBSCRIBE_POST_VALUE,
} from "@anbase/email";
import type { Recipient } from "../core/channel-sender";
import { CONTRACT_MESSAGE, describeChannelSenderContract } from "../core/channel-sender.contract";
import { createRecordingEmail } from "../testing/recording-email";
import { createEmailSender, renderNotificationEmail } from "./email-sender";
import { createSentLinkNotificationLinks } from "./sent-link-notification-links";

const WEB_ORIGIN = "https://khizana.test";
const INTERNAL_MOUNT = "/api/";

const reachable: Recipient = {
  userId: "user-1",
  name: "Sam",
  role: "editor",
  addresses: { email: "sam@example.test" },
};
const unreachable: Recipient = { ...reachable, userId: "user-2", addresses: {} };

describeChannelSenderContract("email", () => {
  const provider = createRecordingEmail();
  return { sender: createEmailSender(provider.port), provider, reachable, unreachable };
});

function renderedWith(origin: string, overrides: Partial<typeof CONTRACT_MESSAGE> = {}) {
  const links = createSentLinkNotificationLinks(origin);
  return renderNotificationEmail({
    ...CONTRACT_MESSAGE,
    openUrl: links.inbox("ws-1"),
    unsubscribeUrl: links.unsubscribe("signed.token"),
    ...overrides,
  });
}

describe("notification email", () => {
  test("carries the RFC 8058 one-click headers on the published unsubscribe path", () => {
    const email = renderedWith(WEB_ORIGIN);

    expect(email.subject).toBe("Your report is ready");
    expect(email.headers).toEqual({
      [LIST_UNSUBSCRIBE_HEADER]: `<${WEB_ORIGIN}/notifications/unsubscribe?token=signed.token>`,
      [LIST_UNSUBSCRIBE_POST_HEADER]: LIST_UNSUBSCRIBE_POST_VALUE,
    });
  });

  test("no rendered part names the internal mount", () => {
    const email = renderedWith(WEB_ORIGIN);
    const parts = [email.html, email.text ?? "", ...Object.values(email.headers ?? {})];

    for (const part of parts) expect(part).not.toContain(INTERNAL_MOUNT);
    expect(email.html).toContain(`${WEB_ORIGIN}/notifications/unsubscribe?token=signed.token`);
  });

  test("an app's markup is escaped and a line break cannot start another header", () => {
    const email = renderedWith(WEB_ORIGIN, {
      appName: "<b>App</b>",
      title: "Hi\r\nBcc: someone@example.test",
      body: '<script>alert("x")</script>\nsecond line',
    });

    expect(email.subject).toBe("Hi Bcc: someone@example.test");
    expect(email.html).not.toContain("<script>");
    expect(email.html).not.toContain("<b>App</b>");
    expect(email.html).toContain(
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;<br>second line",
    );
  });

  test("a local http origin sends the link in the body only", () => {
    const email = renderedWith("http://localhost:3960");
    expect(email.headers).toEqual({});
    expect(email.text).toContain("http://localhost:3960/notifications/unsubscribe?token=");
  });

  test("a plain http origin that is not local is refused", () => {
    expect(() => createSentLinkNotificationLinks("http://khizana.test")).toThrow();
  });
});
