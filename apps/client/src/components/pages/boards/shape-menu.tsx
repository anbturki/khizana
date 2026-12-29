"use client";

import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@anbase/components";
import { Circle, type LucideIcon, Minus, Square } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  CANVAS_TOOL,
  type CanvasTool,
  isShapeTool,
  SHAPE_TOOLS,
  type ShapeTool,
  TOOL_KEYS,
} from "./canvas-tools";
import { TOOL_BUTTON } from "./tool-button";

export const SHAPE_ICONS = {
  rectangle: Square,
  ellipse: Circle,
  line: Minus,
} as const satisfies Record<ShapeTool, LucideIcon>;

export interface ShapeMenuProps {
  readonly tool: CanvasTool;
  readonly onTool: (tool: CanvasTool) => void;
}

/** One toolbar button for the shapes: it shows the last shape picked and lists all three. */
export function ShapeMenu({ tool, onTool }: ShapeMenuProps) {
  const t = useTranslations("pages.canvas");
  const [last, setLast] = useState<ShapeTool>(CANVAS_TOOL.rectangle);
  const shown = isShapeTool(tool) ? tool : last;
  const Icon = SHAPE_ICONS[shown];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label={t("shapes")}
          aria-pressed={isShapeTool(tool)}
          className={TOOL_BUTTON}
          size="icon-sm"
          title={t("shapes")}
          type="button"
          variant="ghost"
        >
          <Icon aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="center" side="top">
        {SHAPE_TOOLS.map((shape) => {
          const ShapeIcon = SHAPE_ICONS[shape];
          return (
            <DropdownMenuItem
              key={shape}
              onSelect={() => {
                setLast(shape);
                onTool(shape);
              }}
            >
              <ShapeIcon aria-hidden />
              {t(`toolNames.${shape}`)}
              <span className="ms-auto text-muted-foreground text-xs">
                {TOOL_KEYS[shape].toUpperCase()}
              </span>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
