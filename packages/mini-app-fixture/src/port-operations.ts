import {
  bindOperation,
  type HostPermission,
  type HostPortsByPermission,
  type MiniAppContext,
  NOTIFY_RECIPIENT_KIND,
  type NotifyRecipients,
  type Operation,
  PermissionNotGrantedError,
  type WorkspaceRole,
} from "@khizana/host-sdk";
import { ownProbe } from "./probe";
import {
  FIXTURE_FILE_TYPES,
  notifyProbeSpec,
  probeEventName,
  publishProbeSpec,
  readProbeFileSpec,
  saveProbeFileSpec,
  scheduleProbeSpec,
  TOUCH_PROBE_JOB,
} from "./spec";

type FixtureContext = MiniAppContext<never, HostPermission>;
type FixtureOperation = Operation<never, HostPermission>;

const PORT = {
  filesRead: "files.read",
  filesWrite: "files.write",
  notifySend: "notify.send",
  schedulerWrite: "scheduler.write",
  eventsPublish: "events.publish",
} as const satisfies Record<string, HostPermission>;
const [TEXT_TYPE] = FIXTURE_FILE_TYPES;
const EVERY_MEMBER: WorkspaceRole = "viewer";
const ALL_MEMBERS: NotifyRecipients = {
  kind: NOTIFY_RECIPIENT_KIND.members,
  minRole: EVERY_MEMBER,
};
const TOUCH_KEY_PREFIX = "touch:";

function granted<K extends HostPermission>(
  ctx: FixtureContext,
  permission: K,
): HostPortsByPermission[K] {
  const ports: Partial<HostPortsByPermission> = ctx.ports;
  const port = ports[permission];
  if (port === undefined) throw new PermissionNotGrantedError(permission);
  return port;
}

function saveProbeFile(): FixtureOperation {
  return bindOperation(saveProbeFileSpec, {
    async handle(ctx, input) {
      const file = await granted(ctx, PORT.filesWrite).save({
        record: ownProbe(input.probeId),
        name: input.name,
        mimeType: TEXT_TYPE,
        bytes: new TextEncoder().encode(input.text),
      });
      return { fileId: file.id, href: file.href };
    },
  });
}

function readProbeFile(): FixtureOperation {
  return bindOperation(readProbeFileSpec, {
    async handle(ctx, input) {
      const content = await granted(ctx, PORT.filesRead).read(input.fileId);
      if (content === null) return { file: null };
      const text = await new Response(content.stream).text();
      return { file: { name: content.file.name, text } };
    },
  });
}

function notifyProbe(): FixtureOperation {
  return bindOperation(notifyProbeSpec, {
    async handle(ctx, input) {
      return granted(ctx, PORT.notifySend).send({
        to: ALL_MEMBERS,
        title: input.title,
        body: input.body,
        subject: ownProbe(input.probeId),
      });
    },
  });
}

function scheduleProbe(): FixtureOperation {
  return bindOperation(scheduleProbeSpec, {
    async handle(ctx, input) {
      const schedule = await granted(ctx, PORT.schedulerWrite).schedule({
        job: TOUCH_PROBE_JOB,
        runAt: new Date(input.runAt),
        input: { probeId: input.probeId },
        key: `${TOUCH_KEY_PREFIX}${input.probeId}`,
      });
      return { scheduleId: schedule.id, runAt: schedule.runAt };
    },
  });
}

function publishProbe(appId: string): FixtureOperation {
  return bindOperation(publishProbeSpec, {
    async handle(ctx, input) {
      return granted(ctx, PORT.eventsPublish).publish({
        name: probeEventName(appId),
        subject: ownProbe(input.probeId),
        data: { probeId: input.probeId },
      });
    },
  });
}

export function createPortOperations(appId: string): readonly FixtureOperation[] {
  return [saveProbeFile(), readProbeFile(), notifyProbe(), scheduleProbe(), publishProbe(appId)];
}
