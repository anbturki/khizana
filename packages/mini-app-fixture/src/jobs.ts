import {
  bindJob,
  type EventSubscriber,
  type HostPermission,
  type Job,
  RECURRENCE_TARGETS,
} from "@khizana/host-sdk";
import { z } from "zod";
import { FIXTURE_AUDIT_VERBS, ownProbe } from "./probe";
import { probeEventName, SWEEP_PROBES_CRON, SWEEP_PROBES_JOB, TOUCH_PROBE_JOB } from "./spec";

const [PER_INSTALLATION] = RECURRENCE_TARGETS;
const ALL_PROBES = "all";

const touchProbeInput = z.object({ probeId: z.string().min(1).max(128) });

function touchProbe(): Job<never, HostPermission, typeof touchProbeInput> {
  const spec = {
    id: TOUCH_PROBE_JOB,
    description: "Records that a scheduled probe ran.",
    input: touchProbeInput,
  };
  return bindJob(spec, async (ctx, input) => {
    await ctx.audit.record({ verb: FIXTURE_AUDIT_VERBS.touched, target: ownProbe(input.probeId) });
  });
}

function sweepProbes(): Job<never, HostPermission> {
  const spec = {
    id: SWEEP_PROBES_JOB,
    description: "Records a sweep once a day for every installation.",
    input: z.object({}),
    recurring: { cron: SWEEP_PROBES_CRON, target: PER_INSTALLATION },
  };
  return bindJob(spec, async (ctx) => {
    await ctx.audit.record({ verb: FIXTURE_AUDIT_VERBS.swept, target: ownProbe(ALL_PROBES) });
  });
}

export function createFixtureJobs(): readonly Job<never, HostPermission>[] {
  return [touchProbe(), sweepProbes()];
}

/** Hears the app's own probe events, which is all a content-free app has to hear. */
export function createFixtureSubscribers(
  appId: string,
): readonly EventSubscriber<never, HostPermission>[] {
  return [
    {
      event: probeEventName(appId),
      async handle(ctx, event) {
        const probeId = event.subject?.id ?? event.id;
        await ctx.audit.record({ verb: FIXTURE_AUDIT_VERBS.received, target: ownProbe(probeId) });
      },
    },
  ];
}
