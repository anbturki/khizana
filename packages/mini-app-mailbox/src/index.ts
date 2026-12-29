import {
  type HostPermission,
  type MiniAppFactory,
  type MiniAppManifest,
  REF_CONTRACT_VERSION,
} from "@khizana/host-sdk";
import { createAddressOperations } from "./addresses";
import { createDomainOperations } from "./domains";
import { createMailboxJobs } from "./jobs";
import { createMessageOperations, receiveMessage } from "./messages";
import { MAILBOX_EVENTS, MAILBOX_KINDS, mailboxSettingsSchema } from "./model";
import { createMailboxResolver, messagePathPattern } from "./resolver";
import { createSentOperations } from "./sent";
import { createTransferOperations } from "./transfer";

export * from "./messages";
export * from "./model";
export * from "./spec";

export const MAILBOX_APP_ID = "mailbox";

export const mailboxManifest: MiniAppManifest<HostPermission, HostPermission> = {
  id: MAILBOX_APP_ID,
  name: "Mailbox",
  shortName: "Mailbox",
  description:
    "Give each agent its own email addresses to receive verification codes and links and to send mail, with every member able to see the mail.",
  icon: "mail",
  accent: "indigo",
  version: "0.2.0",
  minHostVersion: "0.1.0",
  permissions: {
    required: ["records.write", "email.receive"],
    optional: ["events.publish", "notify.send", "email.send"],
  },
  sensitivity: "high",
  settingsSchema: mailboxSettingsSchema,
  events: {
    publishes: [MAILBOX_EVENTS.messageReceived, MAILBOX_EVENTS.addressRequested],
    subscribes: [],
  },
  dataTransfer: {
    imports: [
      { id: "domains", label: "Domains", operation: "import_domains" },
      { id: "addresses", label: "Addresses", operation: "import_addresses" },
    ],
    exports: [
      { id: "domains", label: "Domains", operation: "export_domains" },
      { id: "addresses", label: "Addresses", operation: "export_addresses" },
    ],
  },
  ui: { navLabel: "Mailbox" },
  mcp: { toolsPrefix: "mailbox" },
  references: {
    contractVersion: REF_CONTRACT_VERSION,
    resourceKinds: [
      {
        kind: MAILBOX_KINDS.message,
        label: "Message",
        renderModes: ["link", "card"],
        pathPatterns: [messagePathPattern(MAILBOX_APP_ID)],
        searchable: false,
      },
    ],
    linkKinds: [],
    capabilities: ["match"],
    iconKeys: [MAILBOX_KINDS.message],
  },
};

export const mailboxApp: MiniAppFactory<HostPermission, HostPermission> = (infra) => ({
  manifest: mailboxManifest,
  operations: [
    ...createDomainOperations(infra.clock),
    ...createAddressOperations(infra.clock),
    ...createMessageOperations(),
    ...createSentOperations(infra),
    ...createTransferOperations(infra.clock),
  ],
  resolver: createMailboxResolver(MAILBOX_APP_ID),
  embedder: null,
  jobs: createMailboxJobs(infra.clock),
  mailReceiver: {
    async handle(ctx, mail) {
      const { outcome } = await receiveMessage(ctx, mail, infra.clock(), infra.logger);
      return { outcome };
    },
  },
});
