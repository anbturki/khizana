"use client";

import { Button } from "@anbase/components";
import { cn } from "@anbase/ui";
import { CANVAS_LIMITS } from "@khizana/shared/host";
import {
  Hand,
  ImagePlus,
  type LucideIcon,
  MousePointer2,
  Play,
  Plus,
  Redo2,
  StickyNote,
  Type,
  Undo2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { CANVAS_TOOL, type CanvasTool, TOOL_KEYS } from "./canvas-tools";
import { ShapeMenu } from "./shape-menu";
import { FLOATING_BAR, keepStageFocus, ToolButton, ToolSeparator } from "./tool-button";

const VIEW_TOOLS = [CANVAS_TOOL.select, CANVAS_TOOL.hand] as const;
const DRAW_TOOLS = [CANVAS_TOOL.text] as const;
const PLACE_TOOLS = [CANVAS_TOOL.image, CANVAS_TOOL.note] as const;
type IconTool = (typeof VIEW_TOOLS | typeof DRAW_TOOLS | typeof PLACE_TOOLS)[number];

const TOOL_ICONS = {
  select: MousePointer2,
  hand: Hand,
  text: Type,
  image: ImagePlus,
  note: StickyNote,
} as const satisfies Record<IconTool, LucideIcon>;

export interface CanvasToolBarProps {
  readonly tool: CanvasTool;
  readonly onTool: (tool: CanvasTool) => void;
  readonly onPlay: () => void;
  /** Download menu, in every mode. */
  readonly exportMenu: ReactNode;
  /** Present only in edit mode. */
  readonly editing?: {
    readonly canAdd: boolean;
    readonly canUndo: boolean;
    readonly canRedo: boolean;
    readonly onAddBoard: () => void;
    readonly onUndo: () => void;
    readonly onRedo: () => void;
  };
}

function IconTools(props: {
  tools: readonly IconTool[];
  tool: CanvasTool;
  onTool: (tool: CanvasTool) => void;
}) {
  const t = useTranslations("pages.canvas");
  return props.tools.map((option) => {
    const Icon = TOOL_ICONS[option];
    const label = t("tool", {
      tool: t(`toolNames.${option}`),
      key: TOOL_KEYS[option].toUpperCase(),
    });
    return (
      <ToolButton
        key={option}
        label={label}
        onClick={() => props.onTool(option)}
        pressed={props.tool === option}
      >
        <Icon aria-hidden />
      </ToolButton>
    );
  });
}

/** Select and Hand; Text, shapes, Image and Note while editing; a new board, Play and export. */
export function CanvasToolBar({ tool, onTool, onPlay, exportMenu, editing }: CanvasToolBarProps) {
  const t = useTranslations("pages.canvas");
  return (
    <div
      aria-label={t("tools")}
      className={cn(
        FLOATING_BAR,
        "left-3 max-w-[calc(100%-1.5rem)] overflow-x-auto [scrollbar-width:none] *:shrink-0 @5xl:left-1/2 @5xl:-translate-x-1/2",
      )}
      role="toolbar"
      onMouseDown={keepStageFocus}
    >
      <IconTools onTool={onTool} tool={tool} tools={VIEW_TOOLS} />
      <ToolSeparator />
      {editing === undefined ? null : (
        <>
          <IconTools onTool={onTool} tool={tool} tools={DRAW_TOOLS} />
          <ShapeMenu onTool={onTool} tool={tool} />
          <IconTools onTool={onTool} tool={tool} tools={PLACE_TOOLS} />
          <ToolSeparator />
          <Button
            className="rounded-lg px-2.5"
            disabled={!editing.canAdd}
            onClick={editing.onAddBoard}
            size="sm"
            title={editing.canAdd ? undefined : t("boardLimit", { max: CANVAS_LIMITS.boards })}
            type="button"
            variant="ghost"
          >
            <Plus aria-hidden />
            {t("board")}
          </Button>
        </>
      )}
      <ToolButton label={t("play")} onClick={onPlay}>
        <Play aria-hidden />
      </ToolButton>
      {exportMenu}
      {editing === undefined ? null : (
        <>
          <ToolSeparator />
          <ToolButton disabled={!editing.canUndo} label={t("undo")} onClick={editing.onUndo}>
            <Undo2 aria-hidden />
          </ToolButton>
          <ToolButton disabled={!editing.canRedo} label={t("redo")} onClick={editing.onRedo}>
            <Redo2 aria-hidden />
          </ToolButton>
        </>
      )}
    </div>
  );
}
