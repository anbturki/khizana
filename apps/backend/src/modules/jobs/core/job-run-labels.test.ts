import { describe, expect, test } from "bun:test";
import { ERROR_CODES } from "@anbase/errors";
import { PURGE_SKIP_CODES } from "../../files/core/file-maintenance";
import {
  HANDLER_REJECT_REASONS,
  HANDLER_SKIP_REASONS,
} from "../../mini-apps/core/handler-use-cases";
import { DELIVERY_CODES } from "../../notify/core/delivery";
import { INTERNAL_RUNS, leakedNames } from "../testing/job-run-fixtures";
import { RUN_ERROR_CODES } from "./job-rules";
import { RUN_REASON_CODES, runReasonOf, toJobRunItem } from "./job-run-labels";

const STORED_CODES = [
  ...Object.values(RUN_ERROR_CODES),
  ...Object.values(HANDLER_SKIP_REASONS),
  ...Object.values(HANDLER_REJECT_REASONS),
  ...Object.values(DELIVERY_CODES),
  ...Object.values(PURGE_SKIP_CODES),
  ...ERROR_CODES,
];

describe("job run labels", () => {
  test("every code a run can be stored with has its own reason, with a message", () => {
    for (const stored of STORED_CODES) {
      const reason = runReasonOf(stored);
      expect(reason.code).not.toBe("other");
      expect(RUN_REASON_CODES).toContain(reason.code);
      expect(reason.message).not.toBe("");
    }
  });

  test("a code nothing knows reads as other, never as itself", () => {
    expect(runReasonOf("notify.something_new")).toEqual({
      code: "other",
      message: "No more detail is available.",
    });
  });

  test("system upkeep has no app and a plain name; app work keeps its own names", () => {
    const items = INTERNAL_RUNS.map(toJobRunItem);
    expect(
      items.map(({ id, app, kind, name, cause, reason }) => ({
        id,
        app,
        kind,
        name,
        cause,
        reason: reason?.code,
      })),
    ).toEqual([
      {
        id: "r-system",
        app: null,
        kind: "system_task",
        name: "Notification delivery",
        cause: "system",
        reason: "notifications_off",
      },
      {
        id: "r-purge",
        app: null,
        kind: "system_task",
        name: "File clean-up",
        cause: "system",
        reason: "file_kept",
      },
      {
        id: "r-job",
        app: "notes",
        kind: "job",
        name: "remind",
        cause: "schedule",
        reason: "gave_up",
      },
      {
        id: "r-delivery",
        app: "tasks",
        kind: "event_delivery",
        name: "notes.changed",
        cause: "event",
        reason: "no_longer_offered",
      },
      {
        id: "r-unknown",
        app: "tasks",
        kind: "job",
        name: "sync",
        cause: "schedule",
        reason: "other",
      },
    ]);
  });

  test("no internal name survives the mapping", () => {
    expect(leakedNames(INTERNAL_RUNS.map(toJobRunItem))).toEqual([]);
  });

  test("the guard itself sees the internal names in the stored rows", () => {
    expect(leakedNames(INTERNAL_RUNS).length).toBeGreaterThan(0);
  });

  test("a run that finished cleanly has no reason", () => {
    const [first] = INTERNAL_RUNS;
    if (first === undefined) throw new Error("no fixture");
    expect(toJobRunItem({ ...first, status: "succeeded", lastErrorCode: null }).reason).toBeNull();
  });
});
