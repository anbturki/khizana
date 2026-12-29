"use client";

import type { CanvasContent } from "@khizana/shared/host";
import type { ReactNode } from "react";
import { PROPERTIES_PANEL } from "./canvas-properties";
import { GroupProperties, LinkProperties, NoteProperties } from "./item-properties";
import type { ItemCommands } from "./use-item-commands";
import type { StageSelection } from "./use-stage-selection";

export interface StagePanelProps {
  readonly content: CanvasContent;
  readonly stage: StageSelection;
  readonly items: ItemCommands;
  readonly label: string;
  /** The panel for one selected board. */
  readonly board: ReactNode;
}

/** The right column while editing: several items, a note, a link, or one board. */
export function StagePanel({ content, stage, items, label, board }: StagePanelProps) {
  if (stage.board !== undefined) return board;
  let body: ReactNode = null;
  if (stage.group.length > 0) body = <GroupProperties ids={stage.group} items={items} />;
  else if (stage.note !== undefined) body = <NoteProperties items={items} note={stage.note} />;
  else if (stage.link !== undefined) {
    body = <LinkProperties boards={content.boards} items={items} link={stage.link} />;
  }
  if (body === null) return null;
  return (
    <aside aria-label={label} className={PROPERTIES_PANEL}>
      {body}
    </aside>
  );
}
