import { describe, expect, test } from "bun:test";
import { ConfigError } from "@anbase/env";
import { mailDomain, mailDomainProvision } from "@khizana/db/host";
import {
  bindOperation,
  defineOperationSpec,
  type HostPermission,
  type HostPortsByPermission,
  type MiniAppContext,
  type Operation,
  PermissionNotGrantedError,
} from "@khizana/host-sdk";
import { createFixtureMiniApp, FIXTURE_DEFAULTS } from "@khizana/mini-app-fixture";
import { MAILBOX_APP_ID, mailboxApp } from "@khizana/mini-app-mailbox";
import {
  HOST_ENV_KEYS,
  MAIL_PROVISIONER_KINDS,
  MINI_APP_PURGE_GRACE_DAYS,
} from "@khizana/shared/host";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { EMAIL_AUDIT_ACTIONS } from "../modules/audit/core/audit-actions";
import { EMAIL_ERROR_CODES, type EmailErrorCode } from "../modules/email/application/email-errors";
import { createFakeMailParser, fakeRawMail } from "../modules/email/testing/fake-mail-parser";
import {
  createFakeMailProvisioner,
  type FakeMailProvisioner,
} from "../modules/email/testing/fake-mail-provisioner";
import { loadHostEnv } from "./host-env";
import {
  type AppFactory,
  DEFAULT_GRANT,
  type HostHarness,
  install,
  withHost,
  workspacePath,
} from "./testing/host-harness";

const APP = FIXTURE_DEFAULTS.id;
const RECEIVE = "email.receive" satisfies HostPermission;
const ZONE = { id: "0123456789abcdef0123456789abcdef", name: "mailzone.test" };
const DOMAIN = `khizana.${ZONE.name}`;

const domainInput = z.object({ name: z.string() });
const domainStatus = z.object({ name: z.string(), inboundReady: z.boolean() });

const provisionSpec = defineOperationSpec({
  id: "provision_mail_domain",
  title: "Provision a mail domain",
  description: "Sets a mail domain up in the host's zone.",
  access: "write",
  destructive: false,
  input: domainInput,
  output: domainStatus,
  http: { method: "POST", path: "/mail/domains/:name/provision" },
});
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

function domainsPort(ctx: MiniAppContext<never, HostPermission>) {
  const ports: Partial<HostPortsByPermission> = ctx.ports;
  const port = ports[RECEIVE];
  if (port === undefined) throw new PermissionNotGrantedError(RECEIVE);
  return port;
}

const operations: readonly Operation<never, HostPermission>[] = [
  bindOperation(provisionSpec, {
    async handle(ctx, input) {
      return domainsPort(ctx).provision(input.name);
    },
  }),
  bindOperation(claimSpec, {
    async handle(ctx, input) {
      return domainsPort(ctx).claim(input.name);
    },
  }),
];

function mailApp(): AppFactory {
  const base = createFixtureMiniApp({ optional: [...FIXTURE_DEFAULTS.optional, RECEIVE] });
  return (infra) => {
    const app = base(infra);
    return {
      ...app,
      operations: [...app.operations, ...operations],
      mailReceiver: { handle: async () => ({ outcome: "stored" }) },
    };
  };
}

function harness(provisioner?: FakeMailProvisioner) {
  return { apps: [mailApp()], mailProvisioner: provisioner, mailParser: createFakeMailParser() };
}

function op(h: HostHarness, verb: string, as: string, name = DOMAIN) {
  return h.call("POST", workspacePath(h.ws.a, `/apps/${APP}/mail/domains/${name}/${verb}`), {
    as,
    body: {},
  });
}

function errorCode(body: unknown): string {
  return z.object({ code: z.string() }).parse(body).code;
}

async function provisionRows(h: HostHarness) {
  return h.db.select().from(mailDomainProvision).where(eq(mailDomainProvision.name, DOMAIN));
}

async function installed(h: HostHarness): Promise<void> {
  const grant = [...DEFAULT_GRANT, RECEIVE];
  expect((await install(h, h.ws.a, APP, { grant })).status).toBe(201);
}

const LISTED_DOMAIN = "listed.test";
const MAILBOX_GRANT = ["records.write", "email.receive"];
const DAY_MS = 24 * 60 * 60 * 1000;
const issuedAddress = z.object({ address: z.object({ id: z.string(), address: z.string() }) });

function mailbox(h: HostHarness, method: string, rest: string, body: unknown) {
  return h.call(method, workspacePath(h.ws.a, `/apps/${MAILBOX_APP_ID}${rest}`), {
    as: h.users.owner,
    body,
  });
}

async function issue(h: HostHarness, domain: string) {
  const issued = await mailbox(h, "POST", "/addresses", { label: "Sign-ups", domain });
  expect(issued.status).toBe(200);
  return issuedAddress.parse(issued.body).address;
}

describe("an owner provisions a mail domain in the host's zone", () => {
  test("provisioning makes the name claimable and routable; a second call changes nothing", async () => {
    const provisioner = createFakeMailProvisioner(ZONE);
    await withHost(harness(provisioner), async (h) => {
      await installed(h);
      const before = await op(h, "claim", h.users.owner);
      expect(errorCode(before.body)).toBe(EMAIL_ERROR_CODES.domainNotProvisioned);

      const provisioned = await op(h, "provision", h.users.owner);
      expect(provisioned).toMatchObject({
        status: 200,
        body: { name: DOMAIN, inboundReady: false },
      });
      expect(await provisionRows(h)).toMatchObject([
        { workspaceId: h.ws.a, zoneId: ZONE.id, provisionedBy: h.users.owner },
      ]);

      expect((await op(h, "claim", h.users.owner)).status).toBe(200);
      const mail = { from: "x@example.test", subject: "Hi", text: "Hi", html: "", attachments: [] };
      const raw = fakeRawMail(mail);
      const inbound = { from: mail.from, to: `hi@${DOMAIN}`, rawSize: raw.byteLength, raw };
      expect(await h.host().email.receive(inbound)).toEqual({ accepted: true });

      expect((await op(h, "provision", h.users.owner)).status).toBe(200);
      expect(provisioner.provisionCalls).toBe(1);
      expect(await provisionRows(h)).toHaveLength(1);
      const audited = h.audit.events.filter(
        (event) => event.action === EMAIL_AUDIT_ACTIONS.domainProvisioned,
      );
      expect(audited[0]).toMatchObject({ result: "success", actor: { userId: h.users.owner } });
    });
  });

  test("only the owner provisions, and a failed or out-of-zone provider step leaves no row", async () => {
    const provisioner = createFakeMailProvisioner(ZONE);
    await withHost(harness(provisioner), async (h) => {
      await installed(h);
      expect((await op(h, "provision", h.users.editor)).status).toBe(403);
      expect(provisioner.provisionCalls).toBe(0);

      provisioner.failNext();
      const failed = await op(h, "provision", h.users.owner);
      expect(errorCode(failed.body)).toBe(EMAIL_ERROR_CODES.provisioningFailed);
      expect(await provisionRows(h)).toEqual([]);
      const claim = await op(h, "claim", h.users.owner);
      expect(errorCode(claim.body)).toBe(EMAIL_ERROR_CODES.domainNotProvisioned);

      const outside = await op(h, "provision", h.users.owner, "elsewhere.test");
      expect(errorCode(outside.body)).toBe(EMAIL_ERROR_CODES.outsideZone);
    });
  });

  test("with no provisioner configured, provisioning is refused as before", async () => {
    await withHost(harness(), async (h) => {
      await installed(h);
      const refused = await op(h, "provision", h.users.owner);
      expect(errorCode(refused.body)).toBe(EMAIL_ERROR_CODES.provisioningUnavailable);
      expect(await provisionRows(h)).toEqual([]);
    });
  });

  test("a provisioner half configured fails startup without echoing the token", () => {
    const token = "cf-secret-token-value";
    const env = {
      PAGE_CURSOR_KEY: btoa("k".repeat(32)),
      AUDIT_CURSOR_KEY: btoa("a".repeat(32)),
      NOTIFY_UNSUBSCRIBE_KEY: btoa("u".repeat(32)),
      WEB_APP_URL: "http://localhost:3960",
      [HOST_ENV_KEYS.mailProvisionerKind]: MAIL_PROVISIONER_KINDS[0],
      [HOST_ENV_KEYS.cloudflareMailApiToken]: token,
      [HOST_ENV_KEYS.mailInboundWorkerName]: "khizana-backend",
    };
    expect(() => loadHostEnv(env)).toThrow(ConfigError);
    try {
      loadHostEnv(env);
    } catch (error) {
      expect(String(error)).toContain(HOST_ENV_KEYS.cloudflareMailZoneId);
      expect(String(error)).not.toContain(token);
    }
    const complete = { ...env, [HOST_ENV_KEYS.cloudflareMailZoneId]: ZONE.id };
    expect(loadHostEnv(complete).mailProvisioner).toMatchObject({ zoneId: ZONE.id });
  });

  test("a mailbox address on a provisioned domain gets one Worker rule until released", async () => {
    const provisioner = createFakeMailProvisioner(ZONE);
    const env = (ws: HostHarness["ws"]) => ({
      emailDomains: [{ name: LISTED_DOMAIN, workspaceId: ws.a }],
    });
    await withHost({ ...harness(provisioner), apps: [mailboxApp], env }, async (h) => {
      expect((await install(h, h.ws.a, MAILBOX_APP_ID, { grant: MAILBOX_GRANT })).status).toBe(201);
      const provisioned = await mailbox(h, "POST", "/domains/provision", { name: DOMAIN });
      expect(provisioned.status).toBe(200);

      const address = await issue(h, DOMAIN);
      expect(provisioner.recipients()).toEqual([address.address]);
      const released = await mailbox(h, "DELETE", `/addresses/${address.id}`, { confirm: true });
      expect(released.status).toBe(200);
      expect(provisioner.recipients()).toEqual([]);
      const routed = h.audit.events.filter((e) => e.action === EMAIL_AUDIT_ACTIONS.addressRouted);
      expect(routed).toHaveLength(1);

      const callsBefore = provisioner.routingCalls;
      expect((await mailbox(h, "POST", "/domains", { name: LISTED_DOMAIN })).status).toBe(200);
      const listed = await issue(h, LISTED_DOMAIN);
      await mailbox(h, "DELETE", `/addresses/${listed.id}`, { confirm: true });
      expect(provisioner.routingCalls).toBe(callsBefore);
    });
  });

  test("the zone apex, reserved, listed, nested and malformed names are never provisioned", async () => {
    const provisioner = createFakeMailProvisioner(ZONE);
    const env = (ws: HostHarness["ws"]) => ({
      mailReservedDomains: [`agent.${ZONE.name}`],
      signInMailDomain: `mail.${ZONE.name}`,
      emailDomains: [{ name: `listed.${ZONE.name}`, workspaceId: ws.a }],
    });
    await withHost({ ...harness(provisioner), env }, async (h) => {
      await installed(h);
      const refusals: [string, EmailErrorCode][] = [
        [ZONE.name, EMAIL_ERROR_CODES.domainReserved],
        [`agent.${ZONE.name}`, EMAIL_ERROR_CODES.domainReserved],
        [`inbox.agent.${ZONE.name}`, EMAIL_ERROR_CODES.domainReserved],
        [`mail.${ZONE.name}`, EMAIL_ERROR_CODES.domainReserved],
        [`listed.${ZONE.name}`, EMAIL_ERROR_CODES.domainReserved],
        [`a.b.${ZONE.name}`, EMAIL_ERROR_CODES.outsideZone],
        [`bad_name.${ZONE.name}`, EMAIL_ERROR_CODES.domainInvalid],
      ];
      for (const [name, code] of refusals) {
        const refused = await op(h, "provision", h.users.owner, name);
        const got: { name: string; code: string } = { name, code: errorCode(refused.body) };
        expect(got).toEqual({ name, code });
      }
      const rows = await h.db
        .select()
        .from(mailDomainProvision)
        .where(eq(mailDomainProvision.workspaceId, h.ws.a));
      expect(rows).toEqual([]);
    });
  });

  test("purging the app removes only Khizana's rules, and the name is set up again", async () => {
    const provisioner = createFakeMailProvisioner(ZONE);
    const foreign = `team@${DOMAIN}`;
    await withHost({ ...harness(provisioner), apps: [mailboxApp] }, async (h) => {
      expect((await install(h, h.ws.a, MAILBOX_APP_ID, { grant: MAILBOX_GRANT })).status).toBe(201);
      expect((await mailbox(h, "POST", "/domains/provision", { name: DOMAIN })).status).toBe(200);
      await issue(h, DOMAIN);
      provisioner.addForeignRule(foreign);

      const installation = workspacePath(h.ws.a, `/installations/${MAILBOX_APP_ID}`);
      expect((await h.call("DELETE", installation, { as: h.users.owner })).status).toBe(204);
      const purge = { as: h.users.owner, body: { confirm: true } };
      expect((await h.call("POST", `${installation}/purge`, purge)).status).toBe(200);
      const afterGrace = new Date(Date.now() + (MINI_APP_PURGE_GRACE_DAYS + 1) * DAY_MS);
      await h.host().durable.runtimeFor("in_process").tick(afterGrace);

      expect(provisioner.recipients()).toEqual([foreign]);
      expect(await h.db.$count(mailDomain, eq(mailDomain.name, DOMAIN))).toBe(0);

      expect((await install(h, h.ws.a, MAILBOX_APP_ID, { grant: MAILBOX_GRANT })).status).toBe(201);
      expect((await mailbox(h, "POST", "/domains/provision", { name: DOMAIN })).status).toBe(200);
      const again = await issue(h, DOMAIN);
      expect(provisioner.recipients().sort()).toEqual([foreign, again.address].sort());
    });
  });
});
