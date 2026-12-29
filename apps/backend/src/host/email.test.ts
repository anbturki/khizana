import { describe, expect, test } from "bun:test";
import { rateLimitWindow } from "@khizana/db/host";
import {
  bindOperation,
  defineOperationSpec,
  type HostPermission,
  type HostPortsByPermission,
  type MailReceiver,
  type MiniAppContext,
  type Operation,
  PermissionNotGrantedError,
} from "@khizana/host-sdk";
import {
  createFixtureMiniApp,
  FIXTURE_AUDIT_VERBS,
  FIXTURE_DEFAULTS,
  PROBE_KIND,
} from "@khizana/mini-app-fixture";
import type { HostLimits } from "@khizana/shared/host";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { EMAIL_AUDIT_ACTIONS } from "../modules/audit/core/audit-actions";
import { DNS_RECORD_TYPE } from "../modules/email/application/dns-resolver";
import { EMAIL_ERROR_CODES } from "../modules/email/application/email-errors";
import { MAIL_REJECT_REASON } from "../modules/email/application/inbound-mail";
import {
  LOOP_HEADER,
  LOOP_MARK_UNCHECKED_UNTIL_PARSER_READS_HEADERS,
} from "../modules/email/application/send-rules";
import { createFakeMailParser, fakeRawMail } from "../modules/email/testing/fake-mail-parser";
import {
  createStaticDnsResolver,
  type StaticDnsResolver,
} from "../modules/email/testing/static-dns-resolver";
import {
  type AppFactory,
  DEFAULT_GRANT,
  type HostHarness,
  install,
  withHost,
  workspacePath,
} from "./testing/host-harness";

const APP = FIXTURE_DEFAULTS.id;
const DOMAIN_A = "mail-a.test";
const DOMAIN_B = "mail-b.test";
const UNKNOWN_ADDRESS = "nobody";
const MAIL_PERMISSIONS = {
  receive: "email.receive",
  send: "email.send",
} as const satisfies Record<string, HostPermission>;
const MAIL_GRANT: readonly HostPermission[] = [
  ...DEFAULT_GRANT,
  MAIL_PERMISSIONS.receive,
  MAIL_PERMISSIONS.send,
];

type MailContext = MiniAppContext<never, HostPermission>;

function granted<K extends HostPermission>(ctx: MailContext, permission: K) {
  const ports: Partial<HostPortsByPermission> = ctx.ports;
  const port = ports[permission];
  if (port === undefined) throw new PermissionNotGrantedError(permission);
  return port;
}

const domainInput = z.object({ name: z.string() });
const domainStatus = z.object({ name: z.string(), sendingReady: z.boolean() });

const claimSpec = defineOperationSpec({
  id: "claim_mail_domain",
  title: "Claim a mail domain",
  description: "Claims a mail domain for this app.",
  access: "write",
  destructive: false,
  input: domainInput,
  output: domainStatus,
  http: { method: "POST", path: "/mail/domains/:name/claim" },
});
const releaseSpec = defineOperationSpec({
  id: "release_mail_domain",
  title: "Release a mail domain",
  description: "Gives a mail domain back.",
  access: "write",
  destructive: false,
  input: domainInput,
  output: z.object({ released: z.boolean() }),
  http: { method: "POST", path: "/mail/domains/:name/release" },
});
const checkSpec = defineOperationSpec({
  id: "check_mail_domain",
  title: "Check a mail domain",
  description: "Reads a mail domain's DNS records.",
  access: "write",
  destructive: false,
  input: domainInput,
  output: domainStatus,
  http: { method: "POST", path: "/mail/domains/:name/check" },
});
const sendSpec = defineOperationSpec({
  id: "send_mail",
  title: "Send mail",
  description: "Sends one message.",
  access: "read",
  destructive: false,
  input: z.object({ from: z.string(), to: z.string() }),
  output: z.object({ accepted: z.array(z.string()) }),
  http: { method: "POST", path: "/mail/send" },
});

const mailOperations: readonly Operation<never, HostPermission>[] = [
  bindOperation(claimSpec, {
    async handle(ctx, input) {
      return granted(ctx, MAIL_PERMISSIONS.receive).claim(input.name);
    },
  }),
  bindOperation(releaseSpec, {
    async handle(ctx, input) {
      return { released: await granted(ctx, MAIL_PERMISSIONS.receive).release(input.name) };
    },
  }),
  bindOperation(checkSpec, {
    async handle(ctx, input) {
      return granted(ctx, MAIL_PERMISSIONS.receive).check(input.name);
    },
  }),
  bindOperation(sendSpec, {
    async handle(ctx, input) {
      const message = { from: { address: input.from }, to: [input.to], subject: "Hi", text: "Hi" };
      const sent = await granted(ctx, MAIL_PERMISSIONS.send).send(message, { perHourLimit: 10 });
      return { accepted: [...sent.accepted] };
    },
  }),
];

const mailReceiver: MailReceiver<never, HostPermission> = {
  async handle(ctx, mail) {
    if (mail.to.startsWith(`${UNKNOWN_ADDRESS}@`)) return { outcome: "unknown_address" };
    await ctx.audit.record({
      verb: FIXTURE_AUDIT_VERBS.received,
      target: { kind: PROBE_KIND, id: mail.to },
      summary: { id: mail.id, from: mail.from },
    });
    return { outcome: "stored" };
  },
};

/** The fixture app holding the mail permissions: the mailbox app itself is changing elsewhere. */
function mailApp(): AppFactory {
  const base = createFixtureMiniApp({
    optional: [...FIXTURE_DEFAULTS.optional, MAIL_PERMISSIONS.receive, MAIL_PERMISSIONS.send],
  });
  return (infra) => {
    const app = base(infra);
    return { ...app, operations: [...app.operations, ...mailOperations], mailReceiver };
  };
}

function readyDns() {
  const dns = createStaticDnsResolver();
  const mx = ["10 route1.mx.cloudflare.net.", "20 route2.mx.cloudflare.net."];
  dns.publish(DOMAIN_A, DNS_RECORD_TYPE.mx, mx);
  dns.publish(`cf-bounce.${DOMAIN_A}`, DNS_RECORD_TYPE.mx, mx);
  dns.publish(`cf-bounce._domainkey.${DOMAIN_A}`, DNS_RECORD_TYPE.txt, ['"v=DKIM1; k=rsa; p=AB"']);
  return dns;
}

function options(overrides: { limits?: Partial<HostLimits> } = {}) {
  const parser = createFakeMailParser();
  const dns = readyDns();
  return {
    parser,
    dns,
    harness: {
      apps: [mailApp()],
      dns,
      mailParser: parser,
      limits: overrides.limits,
      env: (ws: HostHarness["ws"]) => ({
        emailDomains: [
          { name: DOMAIN_A, workspaceId: ws.a },
          { name: DOMAIN_B, workspaceId: ws.b },
        ],
      }),
    },
  };
}

function op(h: HostHarness, rest: string, as: string, body: unknown = {}) {
  return h.call("POST", workspacePath(h.ws.a, `/apps/${APP}${rest}`), { as, body });
}

async function setUp(h: HostHarness): Promise<void> {
  expect((await install(h, h.ws.a, APP, { grant: MAIL_GRANT })).status).toBe(201);
  expect((await op(h, `/mail/domains/${DOMAIN_A}/claim`, h.users.owner)).status).toBe(200);
}

const ENVELOPE_FROM = "bounce@example.test";
const SIX_MIB = 6 * 1024 * 1024;

function receive(h: HostHarness, to: string, size?: number) {
  const raw = fakeRawMail({
    from: "header-from@example.test",
    subject: "Code",
    text: "123456",
    html: "",
    attachments: [],
  });
  return h.host().email.receive({ from: ENVELOPE_FROM, to, rawSize: size ?? raw.byteLength, raw });
}

function oversizedStream(): ReadableStream<Uint8Array> {
  const chunk = new Uint8Array(1024 * 1024);
  let sent = 0;
  return new ReadableStream({
    pull(controller) {
      if (sent * chunk.byteLength > SIX_MIB) return controller.close();
      sent += 1;
      controller.enqueue(chunk);
    },
  });
}

function publishSpf(dns: StaticDnsResolver): void {
  const spf = ['"v=spf1 include:_spf.mx.cloudflare.net ~all"'];
  dns.publish(`cf-bounce.${DOMAIN_A}`, DNS_RECORD_TYPE.txt, spf);
}

async function readyToSend(h: HostHarness, dns: StaticDnsResolver): Promise<void> {
  await setUp(h);
  publishSpf(dns);
  const checked = await op(h, `/mail/domains/${DOMAIN_A}/check`, h.users.editor);
  expect(checked.body).toEqual({ name: DOMAIN_A, sendingReady: true });
}

function errorCode(body: unknown): string {
  return z.object({ code: z.string() }).parse(body).code;
}

describe("app mail through the host", () => {
  test("inbound to a claimed domain runs the app as its granter and is audited", async () => {
    const { parser, harness } = options();
    await withHost(harness, async (h) => {
      await setUp(h);

      expect(await receive(h, `hello@${DOMAIN_A}`)).toEqual({ accepted: true });
      const received = h.audit.events.filter(
        (event) => event.action === `${APP}.${PROBE_KIND}.${FIXTURE_AUDIT_VERBS.received}`,
      );
      expect(received).toMatchObject([
        {
          workspaceId: h.ws.a,
          source: "email",
          actor: { userId: h.users.owner },
          summary: { from: ENVELOPE_FROM },
        },
      ]);
      expect(String(received[0]?.summary.id)).toMatch(/^[0-9a-f]{64}$/);

      expect(await receive(h, `${UNKNOWN_ADDRESS}@${DOMAIN_A}`)).toMatchObject({
        accepted: false,
        reason: MAIL_REJECT_REASON.unknownAddress,
      });

      const parsedBefore = parser.calls;
      expect(await receive(h, `hello@${DOMAIN_A}`, SIX_MIB)).toMatchObject({
        reason: MAIL_REJECT_REASON.tooLarge,
      });
      const understated = { from: ENVELOPE_FROM, to: `hello@${DOMAIN_A}`, rawSize: 10 };
      expect(
        await h.host().email.receive({ ...understated, raw: oversizedStream() }),
      ).toMatchObject({ reason: MAIL_REJECT_REASON.tooLarge });
      expect(parser.calls).toBe(parsedBefore);
    });
  });

  test("the production parser reads a real multipart message with an attachment", async () => {
    const { harness } = options();
    await withHost({ ...harness, mailParser: undefined }, async (h) => {
      await setUp(h);
      const mime = [
        "From: Sender <sender@example.test>",
        `To: hello@${DOMAIN_A}`,
        "Subject: Your code",
        "Message-ID: <a@example.test>",
        'Content-Type: multipart/mixed; boundary="b"',
        "",
        "--b",
        "Content-Type: text/plain; charset=utf-8",
        "",
        "Your code is 123456",
        "--b",
        'Content-Type: application/pdf; name="x.pdf"',
        'Content-Disposition: attachment; filename="x.pdf"',
        "Content-Transfer-Encoding: base64",
        "",
        "JVBERi0=",
        "--b--",
        "",
      ].join("\r\n");
      const raw = new TextEncoder().encode(mime);
      const message = { from: ENVELOPE_FROM, to: `hello@${DOMAIN_A}`, rawSize: raw.byteLength };

      expect(await h.host().email.receive({ ...message, raw })).toEqual({ accepted: true });
      const received = h.audit.events.filter(
        (event) => event.action === `${APP}.${PROBE_KIND}.${FIXTURE_AUDIT_VERBS.received}`,
      );
      expect(received).toHaveLength(1);
    });
  });

  test("a domain nobody claimed, or another workspace's, takes no mail and cannot be claimed", async () => {
    await withHost(options().harness, async (h) => {
      await setUp(h);

      expect(await receive(h, `hello@${DOMAIN_B}`)).toMatchObject({
        accepted: false,
        reason: MAIL_REJECT_REASON.unknownDomain,
      });
      expect(await receive(h, "hello@elsewhere.test")).toMatchObject({
        reason: MAIL_REJECT_REASON.unknownDomain,
      });

      const stolen = await op(h, `/mail/domains/${DOMAIN_B}/claim`, h.users.owner);
      expect(stolen.status).toBe(403);
      expect(errorCode(stolen.body)).toBe(EMAIL_ERROR_CODES.domainNotProvisioned);
    });
  });

  test("only the owner claims or releases; a released domain takes no more mail", async () => {
    await withHost(options().harness, async (h) => {
      expect((await install(h, h.ws.a, APP, { grant: MAIL_GRANT })).status).toBe(201);

      const byEditor = await op(h, `/mail/domains/${DOMAIN_A}/claim`, h.users.editor);
      expect(byEditor.status).toBe(403);
      expect(await receive(h, `hello@${DOMAIN_A}`)).toMatchObject({
        reason: MAIL_REJECT_REASON.unknownDomain,
      });

      expect((await op(h, `/mail/domains/${DOMAIN_A}/claim`, h.users.owner)).status).toBe(200);
      expect(await receive(h, `hello@${DOMAIN_A}`)).toEqual({ accepted: true });
      const claims = h.audit.events.filter((e) => e.action === EMAIL_AUDIT_ACTIONS.domainClaimed);
      expect(claims.map((e) => e.result)).toEqual(["failure", "success"]);

      h.rebuild([mailApp()], { emailDomains: [] });
      expect(await receive(h, `hello@${DOMAIN_A}`)).toMatchObject({
        reason: MAIL_REJECT_REASON.unknownDomain,
      });
      const unlisted = await op(h, `/mail/domains/${DOMAIN_A}/check`, h.users.owner);
      expect(unlisted.status).toBe(404);
      h.rebuild([mailApp()]);

      const releasedByEditor = await op(h, `/mail/domains/${DOMAIN_A}/release`, h.users.editor);
      expect(releasedByEditor.status).toBe(403);
      const released = await op(h, `/mail/domains/${DOMAIN_A}/release`, h.users.owner);
      expect(released.body).toEqual({ released: true });
      expect(await receive(h, `hello@${DOMAIN_A}`)).toMatchObject({
        reason: MAIL_REJECT_REASON.unknownDomain,
      });
    });
  });

  test("mail goes out only from a claimed domain checked ready, and within the hourly quota", async () => {
    const { harness, dns } = options({ limits: { emailSendPerActorPerHour: 1 } });
    await withHost(harness, async (h) => {
      await setUp(h);
      const to = "friend@example.test";

      const unclaimed = await op(h, "/mail/send", h.users.editor, { from: "me@other.test", to });
      expect(unclaimed.status).toBe(403);
      expect(errorCode(unclaimed.body)).toBe(EMAIL_ERROR_CODES.senderNotAllowed);

      const unchecked = await op(h, "/mail/send", h.users.editor, { from: `me@${DOMAIN_A}`, to });
      expect(errorCode(unchecked.body)).toBe(EMAIL_ERROR_CODES.senderNotAllowed);

      const noSpf = await op(h, `/mail/domains/${DOMAIN_A}/check`, h.users.editor);
      expect(noSpf.body).toEqual({ name: DOMAIN_A, sendingReady: false });
      publishSpf(dns);
      const checked = await op(h, `/mail/domains/${DOMAIN_A}/check`, h.users.editor);
      expect(checked.body).toEqual({ name: DOMAIN_A, sendingReady: true });

      const byViewer = await op(h, "/mail/send", h.users.viewer, { from: `me@${DOMAIN_A}`, to });
      expect(byViewer.status).toBe(403);

      const sent = await op(h, "/mail/send", h.users.editor, { from: `me@${DOMAIN_A}`, to });
      expect(sent).toMatchObject({ status: 200, body: { accepted: [to] } });
      expect(h.email.sent).toMatchObject([
        {
          from: { address: `me@${DOMAIN_A}` },
          to: [to],
          headers: { [LOOP_HEADER]: LOOP_MARK_UNCHECKED_UNTIL_PARSER_READS_HEADERS },
        },
      ]);
      const audited = h.audit.events.filter((e) => e.action === EMAIL_AUDIT_ACTIONS.sent);
      expect(audited).toMatchObject([
        { app: APP, summary: { fromDomain: DOMAIN_A, recipientCount: 1, rejectedCount: 0 } },
      ]);
      expect(JSON.stringify(audited)).not.toContain(to);
      expect(JSON.stringify(h.email.sent)).not.toContain(h.ws.a);

      const again = await op(h, "/mail/send", h.users.editor, { from: `me@${DOMAIN_A}`, to });
      expect(again.status).toBe(429);
      expect(errorCode(again.body)).toBe(EMAIL_ERROR_CODES.quota);
      expect(h.email.sent).toHaveLength(1);
    });
  });

  test("a failed send or a refused quota leaves no count behind", async () => {
    const { harness, dns } = options({
      limits: { emailSendPerActorPerHour: 5, emailSendPerWorkspacePerDay: 1 },
    });
    await withHost(harness, async (h) => {
      await readyToSend(h, dns);
      const body = { from: `me@${DOMAIN_A}`, to: "friend@example.test" };

      h.email.failNext();
      const failed = await op(h, "/mail/send", h.users.editor, body);
      expect(errorCode(failed.body)).toBe(EMAIL_ERROR_CODES.sendFailed);
      expect((await op(h, "/mail/send", h.users.editor, body)).status).toBe(200);

      const overBudget = await op(h, "/mail/send", h.users.editor, body);
      expect(overBudget.status).toBe(429);
      expect(errorCode(overBudget.body)).toBe(EMAIL_ERROR_CODES.quota);
      const hourlyKey = `email:${h.ws.a}:${APP}:${h.users.editor}`;
      const [hourly] = await h.db
        .select({ count: rateLimitWindow.count })
        .from(rateLimitWindow)
        .where(eq(rateLimitWindow.key, hourlyKey));
      expect(hourly?.count).toBe(2);
      const failures = h.audit.events.filter((e) => e.action === EMAIL_AUDIT_ACTIONS.sendFailed);
      expect(failures).toMatchObject([{ result: "failure", summary: { recipientCount: 1 } }]);
    });
  });
});
