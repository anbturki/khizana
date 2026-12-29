import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { workflowSchedules } from "@anbase/durable";
import { createLogger } from "@anbase/logger";
import { z } from "zod";
import { createHostDurableJobs } from "../modules/jobs/adapters/durable-jobs";
import { WORKFLOW_BINDING } from "./durable-executor";

const WRANGLER_CONFIG = join(import.meta.dir, "../../wrangler.jsonc");
const logger = createLogger({ name: "workflow-config-test", level: "silent" });

const workflow = z.object({ binding: z.string(), schedules: z.array(z.string()) });
const block = z.object({ workflows: z.array(workflow).default([]) });
const config = block.extend({ env: z.record(z.string(), block).default({}) });

describe("wrangler.jsonc Workflow schedules", () => {
  test("every host jobs Workflow is scheduled exactly as the host's durable jobs ask", async () => {
    const parsed = config.parse(JSON.parse(await Bun.file(WRANGLER_CONFIG).text()));
    const jobs = createHostDurableJobs({
      runtime: () => {
        throw new Error("no runtime in a config test");
      },
      kind: "cloudflare_workflows",
      clock: () => new Date(),
      logger,
    });
    const blocks = [parsed, ...Object.values(parsed.env)];
    const hostJobs = blocks.flatMap((entry) =>
      entry.workflows.filter((candidate) => candidate.binding === WORKFLOW_BINDING),
    );

    expect(hostJobs.length).toBe(blocks.length);
    for (const entry of hostJobs) expect(entry.schedules).toEqual(workflowSchedules(jobs));
  });
});
