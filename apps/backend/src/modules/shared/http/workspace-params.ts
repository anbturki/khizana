import { z } from "zod";

const WORKSPACE_ID_MAX_CHARS = 64;

/** Every workspace route's params schema starts here: a params schema drops keys it does not name. */
export const workspaceParams = z.object({
  workspaceId: z.string().min(1).max(WORKSPACE_ID_MAX_CHARS),
});
