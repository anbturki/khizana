import { bindJob, type HostPermission, type Job, RECURRENCE_TARGETS } from "@khizana/host-sdk";
import { z } from "zod";
import { purgeExpiredIn, purgeExpiredMessages, purgeReceipts, purgeReleasedTags } from "./messages";
import { COLLECTIONS, MAILBOX_AUDIT_VERBS, MAILBOX_KINDS } from "./model";
import { recordsOf, settingsOf } from "./store";

const [PER_INSTALLATION] = RECURRENCE_TARGETS;
export const PURGE_JOB = "purge_expired";
const PURGE_CRON = "7 * * * *";
const ALL_MESSAGES = "all";

/** Hourly, because the record quota is shared with every message and a burst of mail can fill it within a day. */
function purgeExpired(clock: () => Date): Job<never, HostPermission> {
  const spec = {
    id: PURGE_JOB,
    description:
      "Deletes received and sent mail older than the retention setting and frees tags released as long ago.",
    input: z.object({}),
    recurring: { cron: PURGE_CRON, target: PER_INSTALLATION },
  };
  return bindJob(spec, async (ctx) => {
    const records = recordsOf(ctx);
    const { retentionDays } = settingsOf(ctx);
    const now = clock();
    const messages = await purgeExpiredMessages(records, retentionDays, now);
    const sent = await purgeExpiredIn(records, COLLECTIONS.sent, retentionDays, now);
    const tags = await purgeReleasedTags(records, retentionDays, now);
    await purgeReceipts(records, now);
    if (messages + sent + tags === 0) return;
    await ctx.audit.record({
      verb: MAILBOX_AUDIT_VERBS.purged,
      target: { kind: MAILBOX_KINDS.message, id: ALL_MESSAGES },
      summary: { messages, sent, tags },
    });
  });
}

export function createMailboxJobs(clock: () => Date): readonly Job<never, HostPermission>[] {
  return [purgeExpired(clock)];
}
