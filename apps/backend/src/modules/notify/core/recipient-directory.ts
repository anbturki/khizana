import type { MiniAppAudience } from "@khizana/shared/host";
import type { Recipient } from "./channel-sender";

export const RECIPIENT_DIRECTORY_KINDS = ["better_auth"] as const;
export type RecipientDirectoryKind = (typeof RECIPIENT_DIRECTORY_KINDS)[number];

export interface RecipientFilter {
  /** Absent: every member. */
  readonly userIds?: readonly string[];
}

export interface RecipientDirectory {
  /** Members only: a user outside the workspace is left out, never an error. */
  members(workspaceId: string, filter: RecipientFilter): Promise<readonly Recipient[]>;
}

export const NOTIFYING_APP_KINDS = ["installations"] as const;
export type NotifyingAppKind = (typeof NOTIFYING_APP_KINDS)[number];

export interface NotifyingApp {
  readonly name: string;
  readonly audience: MiniAppAudience;
}

export interface NotifyingApps {
  /** Null unless the app is installed and usable in the workspace. */
  find(workspaceId: string, app: string): Promise<NotifyingApp | null>;
}
