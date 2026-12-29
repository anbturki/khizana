import type { MiniAppSensitivity, WidgetShape, WidgetSize } from "@khizana/shared/host";
import type { CallContext } from "../../shared/call-context";

export interface DeclaredWidget {
  readonly key: string;
  readonly title: string;
  readonly shape: WidgetShape;
  readonly sizes: readonly WidgetSize[];
  readonly operation: string;
  /** The operation's own parse of an empty input, so defaults apply as on any other call. */
  readonly input: unknown;
  readonly field: string | null;
}

export interface ReachableApp {
  readonly app: string;
  readonly name: string;
  /** Whether the member keeps the app in their lists; a hidden app offers nothing new. */
  readonly shown: boolean;
  readonly sensitivity: MiniAppSensitivity;
  readonly widgets: readonly DeclaredWidget[];
}

export interface CallerReach {
  /** Apps the caller may open now: installed, in their audience and in the call's app scope. */
  readonly apps: ReadonlyMap<string, ReachableApp>;
}

export interface NamedSource {
  readonly id: string;
  readonly name: string;
}

/** What a member may place on home, read live; a widget row never holds this data. */
export interface WidgetSources {
  reach(ctx: CallContext): Promise<CallerReach>;
  /** The named pages that exist outside the trash, with their titles. */
  livePages(workspaceId: string, ids: readonly string[]): Promise<readonly NamedSource[]>;
  /** The opening text of each named page outside the trash, by page id. */
  pageExcerpts(workspaceId: string, ids: readonly string[]): Promise<ReadonlyMap<string, string>>;
  /** Spaces whose root page is outside the trash. */
  liveSpaces(workspaceId: string): Promise<readonly NamedSource[]>;
  /**
   * Runs one of the app's read operations as the caller, with the same checks as any surface;
   * NotFound when the caller can no longer reach the app.
   */
  readOperation(ctx: CallContext, call: OperationCall): Promise<unknown>;
}

export interface OperationCall {
  readonly app: string;
  readonly operation: string;
  readonly input: unknown;
}
