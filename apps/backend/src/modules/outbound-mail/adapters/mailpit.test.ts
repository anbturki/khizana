import { afterEach, describe, expect, test } from "bun:test";
import { EmailSendError } from "../application/email-errors";
import { mailpitEmailAdapter } from "./mailpit";

interface CapturedRequest {
  url: string;
  method: string | undefined;
  body: unknown;
}

const config = {
  baseUrl: "http://localhost:8025",
  fromAddress: "noreply@example.com",
  fromName: "App",
  tags: ["app"],
};

describe("mailpitEmailAdapter", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  function stubFetch(response: Response): CapturedRequest[] {
    const requests: CapturedRequest[] = [];
    globalThis.fetch = (async (url: URL, init: RequestInit) => {
      requests.push({
        url: String(url),
        method: init.method,
        body: JSON.parse(String(init.body)),
      });
      return response;
    }) as unknown as typeof fetch;
    return requests;
  }

  test("posts the message to the send endpoint with the configured sender and tags", async () => {
    const requests = stubFetch(Response.json({ ID: "abc123" }));
    const port = mailpitEmailAdapter(config);

    const result = await port.send({
      to: "a@b.com",
      subject: "Hello",
      html: "<p>Hi</p>",
      text: "Hi",
      replyTo: "help@example.com",
      headers: { "List-Unsubscribe": "<https://example.com/u>" },
    });

    expect(result).toEqual({ messageId: "abc123", accepted: ["a@b.com"], rejected: [] });
    expect(requests).toEqual([
      {
        url: "http://localhost:8025/api/v1/send",
        method: "POST",
        body: {
          From: { Email: "noreply@example.com", Name: "App" },
          To: [{ Email: "a@b.com" }],
          Subject: "Hello",
          HTML: "<p>Hi</p>",
          Text: "Hi",
          ReplyTo: [{ Email: "help@example.com" }],
          Headers: { "List-Unsubscribe": "<https://example.com/u>" },
          Tags: ["app"],
        },
      },
    ]);
  });

  test("a per-send sender overrides the configured one", async () => {
    const requests = stubFetch(Response.json({ ID: "x" }));
    const port = mailpitEmailAdapter(config);

    await port.send({
      to: "a@b.com",
      subject: "s",
      html: "<p></p>",
      from: { address: "other@example.com" },
    });

    expect(requests[0]?.body).toMatchObject({ From: { Email: "other@example.com" } });
  });

  test("a reply without an ID gives a null message id", async () => {
    stubFetch(Response.json({}));
    const port = mailpitEmailAdapter(config);

    const result = await port.send({ to: "a@b.com", subject: "s", html: "<p></p>" });

    expect(result).toEqual({ messageId: null, accepted: ["a@b.com"], rejected: [] });
  });

  test("sends to several recipients with cc and bcc, and a text-only body", async () => {
    const requests = stubFetch(Response.json({ ID: "x" }));
    const port = mailpitEmailAdapter(config);

    const result = await port.send({
      to: ["a@b.com", "c@d.com"],
      cc: ["e@f.com"],
      bcc: ["g@h.com"],
      subject: "s",
      text: "plain",
    });

    expect(requests[0]?.body).toMatchObject({
      To: [{ Email: "a@b.com" }, { Email: "c@d.com" }],
      Cc: [{ Email: "e@f.com" }],
      Bcc: ["g@h.com"],
      Text: "plain",
    });
    expect(Object.hasOwn(Object(requests[0]?.body), "HTML")).toBe(false);
    expect(result.accepted).toEqual(["a@b.com", "c@d.com", "e@f.com", "g@h.com"]);
  });

  test("a non-2xx reply throws with the status", async () => {
    stubFetch(Response.json({ Error: "bad" }, { status: 400 }));
    const port = mailpitEmailAdapter(config);

    const send = port.send({ to: "a@b.com", subject: "s", html: "<p></p>" });

    await expect(send).rejects.toThrow(EmailSendError);
    await expect(send).rejects.toThrow("status 400");
  });
});
