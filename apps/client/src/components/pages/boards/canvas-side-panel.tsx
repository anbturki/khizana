"use client";

import { useTranslations } from "next-intl";
import { CanvasProperties } from "./canvas-properties";
import { StagePanel } from "./stage-panel";
import type { CanvasDocument } from "./use-canvas-document";
import type { CanvasEditorState } from "./use-canvas-editor";

export interface CanvasSidePanelProps {
  readonly doc: CanvasDocument;
  readonly editor: CanvasEditorState;
}

/** The properties column while editing: the selected board, its elements, or other items. */
export function CanvasSidePanel({ doc, editor }: CanvasSidePanelProps) {
  const t = useTranslations("pages.canvas");
  const { content } = doc;
  const { board } = editor.stage;
  const { commands } = editor;

  return (
    <StagePanel
      board={
        board === undefined ? null : (
          <CanvasProperties
            board={board}
            boardActions={{
              canStep: (step) => commands.canStep(board.id, step),
              canRemove: content.boards.length > 1,
              canDuplicate: commands.canAdd,
              onChange: (change, typing) => commands.change(board.id, change, typing),
              onStep: (step) => commands.step(board.id, step),
              onDuplicate: () => commands.duplicate(board.id),
              onRemove: () => commands.remove(board.id),
              onEditContent: () => editor.enterElements(board.id),
            }}
            elements={editor.elements}
            onHtmlChange={(html) => commands.change(board.id, { html }, `html:${board.id}`)}
            onStylesChange={(styles) => doc.commit({ ...content, styles }, "styles")}
            onTweak={editor.items.tweak}
            styles={content.styles}
          />
        )
      }
      content={content}
      items={editor.items}
      label={t("properties")}
      stage={editor.stage}
    />
  );
}
