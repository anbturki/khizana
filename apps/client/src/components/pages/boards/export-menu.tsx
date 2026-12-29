"use client";

import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@anbase/components";
import type { Board, CanvasContent } from "@khizana/shared/host";
import { Download } from "lucide-react";
import { useTranslations } from "next-intl";
import { boardName } from "@/features/pages/board-edits";
import {
  boardSvg,
  canvasSvg,
  downloadBlob,
  EXPORT_PIXEL_RATIO,
  ExportError,
  svgBlob,
  svgToPng,
} from "@/features/pages/canvas-export";
import { TOOL_BUTTON } from "./tool-button";

export interface ExportMenuProps {
  readonly content: CanvasContent;
  readonly board: Board | undefined;
  readonly pageTitle: string;
  readonly onNotice: (message: string) => void;
}

/** Downloads a board or the whole canvas as a picture, drawn here in the browser. */
export function ExportMenu({ content, board, pageTitle, onNotice }: ExportMenuProps) {
  const t = useTranslations("pages.canvas");

  async function run(task: () => Promise<void>) {
    try {
      await task();
    } catch (error) {
      if (!(error instanceof ExportError)) throw error;
      onNotice(t(`exportFailed.${error.reason}`));
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label={t("export")}
          className={TOOL_BUTTON}
          size="icon-sm"
          title={t("export")}
          type="button"
          variant="ghost"
        >
          <Download aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="center" side="top">
        <DropdownMenuItem
          disabled={board === undefined}
          onSelect={() =>
            run(async () => {
              if (board === undefined) return;
              const png = await svgToPng(boardSvg(board, content.styles), EXPORT_PIXEL_RATIO.board);
              downloadBlob(png, `${boardName(board, t("untitledBoard"))}.png`);
            })
          }
        >
          {t("exportBoardPng")}
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() =>
            run(async () => {
              const png = await svgToPng(canvasSvg(content), EXPORT_PIXEL_RATIO.canvas);
              downloadBlob(png, `${pageTitle}.png`);
            })
          }
        >
          {t("exportCanvasPng")}
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => downloadBlob(svgBlob(canvasSvg(content)), `${pageTitle}.svg`)}
        >
          {t("exportCanvasSvg")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
