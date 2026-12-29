import { defineOperationSpec, parseRef } from "@khizana/host-sdk";
import { z } from "zod";

export const PROBE_KIND = "probe";

export const fixtureSettingsSchema = z.object({ greeting: z.string().default("hi") });

const probeId = z.string().min(1).max(128);
const refUri = z.string().refine((uri) => parseRef(uri) !== null, "Not a reference.");

export const pingHostSpec = defineOperationSpec({
  id: "ping_host",
  title: "Ping",
  description: "Checks that the app answers. Use it to test a connection.",
  access: "read",
  destructive: false,
  input: z.object({}),
  output: z.object({ pong: z.literal(true), greeting: z.string() }),
  http: { method: "GET", path: "/ping" },
  telegram: { command: "ping", description: "Check that the app answers" },
});

export const indexProbeSpec = defineOperationSpec({
  id: "index_probe",
  title: "Index a probe",
  description: "Adds a probe to workspace search when search is allowed.",
  access: "write",
  destructive: false,
  input: z.object({
    probeId,
    title: z.string().max(200).default("Probe"),
    body: z.string().default(""),
  }),
  output: z.object({ indexed: z.boolean(), probeId }),
  http: { method: "POST", path: "/probes/:probeId/index" },
});

export const mentionProbesSpec = defineOperationSpec({
  id: "mention_probes",
  title: "Mention references",
  description: "Replaces the references a probe mentions.",
  access: "write",
  destructive: false,
  input: z.object({ probeId, targets: z.array(refUri).max(50) }),
  output: z.object({ added: z.number().int(), removed: z.number().int() }),
  http: { method: "POST", path: "/probes/:probeId/mentions" },
});

export const forgetProbeSpec = defineOperationSpec({
  id: "forget_probe",
  title: "Forget a probe",
  description: "Marks a probe deleted for links and drops it from search.",
  access: "write",
  destructive: true,
  input: z.object({ probeId, confirm: z.literal(true) }),
  output: z.object({ tombstoned: z.number().int(), unindexed: z.boolean() }),
  http: { method: "DELETE", path: "/probes/:probeId" },
});

export const FIXTURE_FILE_TYPES = ["text/plain"] as const;
export const TOUCH_PROBE_JOB = "touch_probe";
export const SWEEP_PROBES_JOB = "sweep_probes";
export const SWEEP_PROBES_CRON = "0 3 * * *";

export function probeEventName(appId: string): string {
  return `${appId}.probe_published`;
}

const fileId = z.string().min(1).max(128);

export const saveProbeFileSpec = defineOperationSpec({
  id: "save_probe_file",
  title: "Save a probe file",
  description: "Stores a text file on a probe when files are allowed.",
  access: "write",
  destructive: false,
  input: z.object({ probeId, name: z.string().min(1).max(255), text: z.string().max(10_000) }),
  output: z.object({ fileId, href: z.string() }),
  http: { method: "POST", path: "/probes/:probeId/files" },
});

export const readProbeFileSpec = defineOperationSpec({
  id: "read_probe_file",
  title: "Read a probe file",
  description: "Reads back a text file this app saved.",
  access: "read",
  destructive: false,
  input: z.object({ fileId }),
  output: z.object({ file: z.object({ name: z.string(), text: z.string() }).nullable() }),
  http: { method: "GET", path: "/files/:fileId" },
});

export const notifyProbeSpec = defineOperationSpec({
  id: "notify_probe",
  title: "Notify about a probe",
  description: "Sends every member a notification about a probe.",
  access: "write",
  destructive: false,
  input: z.object({ probeId, title: z.string().min(1).max(120), body: z.string().max(2_000) }),
  output: z.object({ notified: z.number().int() }),
  http: { method: "POST", path: "/probes/:probeId/notify" },
});

export const scheduleProbeSpec = defineOperationSpec({
  id: "schedule_probe",
  title: "Schedule a probe",
  description: "Runs the touch_probe job for a probe at a later time.",
  access: "write",
  destructive: false,
  input: z.object({ probeId, runAt: z.iso.datetime({ offset: true }) }),
  output: z.object({ scheduleId: z.string(), runAt: z.string() }),
  http: { method: "POST", path: "/probes/:probeId/schedule" },
});

export const publishProbeSpec = defineOperationSpec({
  id: "publish_probe",
  title: "Publish a probe event",
  description: "Publishes an event about a probe for subscribed apps.",
  access: "write",
  destructive: false,
  input: z.object({ probeId }),
  output: z.object({ eventId: z.string() }),
  http: { method: "POST", path: "/probes/:probeId/publish" },
});

export const FIXTURE_OPERATION_SPECS = [
  pingHostSpec,
  indexProbeSpec,
  mentionProbesSpec,
  forgetProbeSpec,
  saveProbeFileSpec,
  readProbeFileSpec,
  notifyProbeSpec,
  scheduleProbeSpec,
  publishProbeSpec,
] as const;
