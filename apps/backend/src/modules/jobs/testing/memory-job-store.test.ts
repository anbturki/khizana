import { createKeysetCursorCodec } from "@anbase/db";
import { workspaces } from "../../shared/testing/workspaces";
import { describeJobStoreContract } from "../core/job-store.contract";
import { createMemoryJobStore } from "./memory-job-store";

const CURSOR_KEY_BYTES = 32;
const cursors = createKeysetCursorCodec(
  Buffer.from(crypto.getRandomValues(new Uint8Array(CURSOR_KEY_BYTES))).toString("base64"),
);

describeJobStoreContract("memory", (work) =>
  work({
    store: createMemoryJobStore({ cursors }),
    ws: workspaces(),
    decodeCursor: (raw) => cursors.decode(raw, String),
  }),
);
