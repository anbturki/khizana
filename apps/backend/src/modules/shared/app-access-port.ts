import type { WorkspaceRole } from "@khizana/shared/host";
import type { CallContext } from "./call-context";

export interface AppAccess {
  readonly role: WorkspaceRole;
  /** Apps whose data the caller may read or change in this workspace. */
  readonly accessible: ReadonlySet<string>;
  /** Accessible apps the caller has not hidden; drives lists, never access. */
  readonly shown: ReadonlySet<string>;
}

export interface AppAccessPort {
  forCaller(ctx: CallContext): Promise<AppAccess>;
}
