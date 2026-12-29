import { createKeysetCursorCodec } from "@anbase/db";
import { inRolledBackTransaction, seedWorkspaces } from "../../shared/testing/host-database";
import {
  CONTRACT_SYMMETRIC_KINDS,
  describeLinkRepositoryContract,
} from "../core/link-repository.contract";
import { createDrizzleLinkRepository } from "./drizzle-links";

const CURSOR_KEY_BYTES = 32;
const cursors = createKeysetCursorCodec(
  Buffer.from(crypto.getRandomValues(new Uint8Array(CURSOR_KEY_BYTES))).toString("base64"),
);

describeLinkRepositoryContract("postgres", (work) =>
  inRolledBackTransaction((exec) =>
    work({
      links: createDrizzleLinkRepository(exec, {
        cursors,
        symmetricKinds: CONTRACT_SYMMETRIC_KINDS,
      }),
      decodeCursor: (raw) => cursors.decode(raw, (value) => value),
      workspaces: () => seedWorkspaces(exec),
    }),
  ),
);
