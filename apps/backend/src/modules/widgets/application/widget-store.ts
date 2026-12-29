import type { WidgetSize, WidgetSourceColumns } from "@khizana/shared/host";
import type { AuditedScope } from "../../audit/core/run-audited";

export interface StoredWidget extends WidgetSourceColumns {
  readonly id: string;
  readonly workspaceId: string;
  readonly memberId: string;
  readonly size: WidgetSize;
  readonly position: number;
  readonly createdAt: Date;
}

export type NewWidget = Omit<StoredWidget, "createdAt">;

export interface WidgetPlacement {
  readonly id: string;
  readonly position: number;
}

/** Every method is scoped to one member's home in one workspace: anyone else's row is missing. */
export interface WidgetRepository {
  /**
   * Holds the member's layout until the transaction ends, so two changes to one home run one
   * after the other, including two adds to an empty home.
   */
  lockLayout(workspaceId: string, memberId: string): Promise<void>;
  /** Whether the member's home already got its default, whatever it holds now. */
  isInitialized(workspaceId: string, memberId: string): Promise<boolean>;
  markInitialized(workspaceId: string, memberId: string, at: Date): Promise<void>;
  /** The member's widgets by position. */
  listLayout(workspaceId: string, memberId: string): Promise<readonly StoredWidget[]>;
  insertWidgets(widgets: readonly NewWidget[]): Promise<void>;
  setSize(workspaceId: string, memberId: string, id: string, size: WidgetSize): Promise<void>;
  place(
    workspaceId: string,
    memberId: string,
    placements: readonly WidgetPlacement[],
  ): Promise<void>;
  deleteWidgets(workspaceId: string, memberId: string, ids: readonly string[]): Promise<void>;
}

export interface WidgetTxScope extends AuditedScope {
  readonly widgets: WidgetRepository;
}
