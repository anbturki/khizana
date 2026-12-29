import {
  APP_RUN_HANDLERS,
  JOB_RUN_HANDLERS,
  PLATFORM_APP,
  PLATFORM_JOBS,
} from "@khizana/shared/host";
import { PURGE_SKIP_CODES } from "../../files/core/file-maintenance";
import { HANDLER_SKIP_REASONS } from "../../mini-apps/core/handler-use-cases";
import { DELIVERY_CODES } from "../../notify/core/delivery";
import { RUN_ERROR_CODES } from "../core/job-rules";
import type { JobRunView } from "../core/use-case-types";

const DUE = new Date("2026-09-28T10:00:00.000Z");
const FINISHED = new Date("2026-09-28T10:00:05.000Z");
const UNKNOWN_CODE = "vendor_said_no";

const base = {
  attempts: 1,
  dueAt: DUE,
  finishedAt: FINISHED,
  createdAt: DUE,
} as const;

/** Runs as the store holds them, each carrying a name the host keeps to itself. */
export const INTERNAL_RUNS: readonly JobRunView[] = [
  {
    ...base,
    id: "r-system",
    app: PLATFORM_APP,
    handlerKind: PLATFORM_APP,
    handler: "notify.deliver",
    triggerKind: "host",
    status: "skipped",
    lastErrorCode: DELIVERY_CODES.channelOff,
  },
  {
    ...base,
    id: "r-purge",
    app: PLATFORM_APP,
    handlerKind: PLATFORM_APP,
    handler: "files.purge",
    triggerKind: "host",
    status: "skipped",
    lastErrorCode: PURGE_SKIP_CODES.live,
  },
  {
    ...base,
    id: "r-job",
    app: "notes",
    handlerKind: "app_job",
    handler: "remind",
    triggerKind: "schedule",
    status: "failed",
    lastErrorCode: RUN_ERROR_CODES.retriesExhausted,
  },
  {
    ...base,
    id: "r-delivery",
    app: "tasks",
    handlerKind: "app_subscriber",
    handler: "notes.changed",
    triggerKind: "event",
    status: "skipped",
    lastErrorCode: HANDLER_SKIP_REASONS.handlerMissing,
  },
  {
    ...base,
    id: "r-unknown",
    app: "tasks",
    handlerKind: "app_job",
    handler: "sync",
    triggerKind: "schedule",
    status: "failed",
    lastErrorCode: UNKNOWN_CODE,
  },
];

/** Every host-internal word that must never reach a job runs listing. */
export const INTERNAL_RUN_NAMES: readonly string[] = [
  ...new Set([
    ...JOB_RUN_HANDLERS,
    ...APP_RUN_HANDLERS,
    "host",
    ...PLATFORM_JOBS,
    ...Object.values(DELIVERY_CODES),
    ...Object.values(PURGE_SKIP_CODES),
    RUN_ERROR_CODES.retriesExhausted,
    HANDLER_SKIP_REASONS.handlerMissing,
    UNKNOWN_CODE,
    "handlerKind",
    "triggerKind",
    "lastErrorCode",
    '"handler"',
  ]),
];

export function leakedNames(output: unknown): readonly string[] {
  const serialized = JSON.stringify(output);
  return INTERNAL_RUN_NAMES.filter((name) => serialized.includes(name));
}
