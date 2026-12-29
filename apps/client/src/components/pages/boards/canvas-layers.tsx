"use client";

import { Input } from "@anbase/components";
import { cn } from "@anbase/ui";
import { type Board, CANVAS_LIMITS } from "@khizana/shared/host";
import { Square } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { boardName } from "@/features/pages/board-edits";

const DRAG_TYPE = "application/x-khizana-board";

export interface CanvasLayersProps {
  readonly boards: readonly Board[];
  readonly selectedId: string | null;
  readonly onSelect: (boardId: string) => void;
  /** Present only in edit mode: rename on double-click and drag to reorder. */
  readonly editing?: {
    readonly onRename: (boardId: string, title: string) => void;
    readonly onMove: (boardId: string, index: number) => void;
  };
}

interface RenameFieldProps {
  readonly board: Board;
  readonly label: string;
  readonly onDone: (title: string | null) => void;
}

function RenameField({ board, label, onDone }: RenameFieldProps) {
  const [title, setTitle] = useState(board.title);
  return (
    <Input
      aria-label={label}
      autoFocus
      className="h-8"
      maxLength={CANVAS_LIMITS.boardTitleChars}
      onBlur={() => onDone(title)}
      onChange={(event) => setTitle(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter") onDone(title);
        if (event.key === "Escape") onDone(null);
      }}
      value={title}
    />
  );
}

/** The canvas's boards in order; the selected one differs by tone only. */
export function CanvasLayers({ boards, selectedId, onSelect, editing }: CanvasLayersProps) {
  const t = useTranslations("pages.canvas");
  const [renaming, setRenaming] = useState<string | null>(null);

  function finishRename(boardId: string, title: string | null) {
    setRenaming(null);
    if (title !== null) editing?.onRename(boardId, title);
  }

  return (
    <nav
      aria-label={t("layers")}
      className="hidden w-58 shrink-0 flex-col gap-1.5 overflow-auto bg-card p-3 md:flex"
    >
      <h2 className="px-2 pt-2 pb-0.5 font-semibold text-[11px] text-muted-foreground uppercase tracking-wider">
        {t("boards")}
      </h2>
      <ol className="flex flex-col gap-0.5">
        {boards.map((board, index) => (
          <li
            key={board.id}
            onDragOver={(event) => {
              if (editing !== undefined) event.preventDefault();
            }}
            onDrop={(event) => {
              const moving = event.dataTransfer.getData(DRAG_TYPE);
              if (moving !== "") editing?.onMove(moving, index);
            }}
          >
            {renaming === board.id ? (
              <RenameField
                board={board}
                label={t("boardTitle")}
                onDone={(title) => finishRename(board.id, title)}
              />
            ) : (
              <button
                aria-current={board.id === selectedId ? "true" : undefined}
                className={cn(
                  "flex h-8 w-full items-center gap-2 rounded-lg px-2 text-start text-[13px] hover:bg-well aria-[current=true]:bg-accent aria-[current=true]:text-primary-text",
                  FOCUS_RING,
                )}
                draggable={editing !== undefined}
                onClick={() => onSelect(board.id)}
                onDoubleClick={() => {
                  if (editing !== undefined) setRenaming(board.id);
                }}
                onDragStart={(event) => event.dataTransfer.setData(DRAG_TYPE, board.id)}
                type="button"
              >
                <Square aria-hidden className="size-3.5 shrink-0" />
                <span className="min-w-0 flex-1 truncate">
                  {boardName(board, t("untitledBoard"))}
                </span>
                <small className="text-[11px] text-muted-foreground">{board.w}</small>
              </button>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
