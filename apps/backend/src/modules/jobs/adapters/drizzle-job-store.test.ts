import { createKeysetCursorCodec } from "@anbase/db";
import { organization } from "@khizana/db";
import type { HostDbExecutor } from "@khizana/db/host";
import { inRolledBackTransaction } from "../../shared/testing/host-database";
import { workspaces } from "../../shared/testing/workspaces";
import { describeJobStoreContract } from "../core/job-store.contract";
import { createDrizzleJobStore } from "./drizzle-job-store";

const CURSOR_KEY_BYTES = 32;
const cursors = createKeysetCursorCodec(
  Buffer.from(crypto.getRandomValues(new Uint8Array(CURSOR_KEY_BYTES))).toString("base64"),
);

// Job tables reference the workspace, which is an organization row.
async function insertWorkspaces(exec: HostDbExecutor, ids: readonly string[]): Promise<void> {
  const createdAt = new Date();
  await exec
    .insert(organization)
    .values(ids.map((id) => ({ id, name: id, slug: `ws-${id}`, createdAt })));
}

describeJobStoreContract("postgres", (work) =>
  inRolledBackTransaction(async (exec) => {
    const ws = workspaces();
    await insertWorkspaces(exec, [ws.a, ws.b]);
    await work({
      store: createDrizzleJobStore(exec, { cursors }),
      ws,
      decodeCursor: (raw) => cursors.decode(raw, String),
    });
  }),
);
