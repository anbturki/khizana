"use client";

import { Button, DialogContent, DialogRoot, DialogTitle } from "@anbase/components";
import { cn } from "@anbase/ui";
import type { Board, CanvasLink } from "@khizana/shared/host";
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { boardName } from "@/features/pages/board-edits";
import { linksFrom } from "@/features/pages/canvas-items";
import { BoardFrame } from "./board-frame";

// Full screen on purpose: play mode is the boards alone, not a floating layer over the page.
const CONTENT_CLASS =
  "inset-0 flex max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 bg-[#1d1c1a] p-0 text-white outline-none sm:max-w-none";
const DARK_BUTTON = "text-white hover:bg-white/12 hover:text-white";
const STEP = { previous: -1, next: 1 } as const;

export interface CanvasPlayProps {
  readonly pageTitle: string;
  readonly boards: readonly Board[];
  /** Flow arrows; a board with some leaving it offers them as its next steps. */
  readonly links: readonly CanvasLink[];
  readonly styles: string;
  readonly board: Board;
  readonly onBoard: (boardId: string) => void;
  readonly onClose: () => void;
}

/** One board at a time, as large as the screen allows, stepped with the arrows or the dots. */
export function CanvasPlay({
  pageTitle,
  boards,
  links,
  styles,
  board,
  onBoard,
  onClose,
}: CanvasPlayProps) {
  const t = useTranslations("pages.canvas");
  const index = boards.findIndex((each) => each.id === board.id);
  const name = boardName(board, t("untitledBoard"));
  const exits = linksFrom(links, board.id).flatMap((link) => {
    const target = boards.find((each) => each.id === link.to);
    return target === undefined ? [] : [{ link, target }];
  });

  function go(offset: number) {
    const followed = offset === STEP.next ? exits[0] : undefined;
    const next = followed?.target ?? boards[index + offset];
    if (next !== undefined) onBoard(next.id);
  }

  return (
    <DialogRoot onOpenChange={(open) => open || onClose()} open>
      <DialogContent
        aria-describedby={undefined}
        className={CONTENT_CLASS}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") go(STEP.previous);
          if (event.key === "ArrowRight") go(STEP.next);
        }}
        showCloseButton={false}
      >
        <div className="flex h-14 shrink-0 items-center gap-3 px-4 text-sm">
          <Button className={DARK_BUTTON} onClick={onClose} size="sm" type="button" variant="ghost">
            <ArrowLeft aria-hidden />
            {t("backToCanvas")}
          </Button>
          <DialogTitle className="truncate font-semibold text-sm">{pageTitle}</DialogTitle>
          <span className="hidden truncate opacity-70 md:inline">
            {t("playPosition", { board: name, number: index + 1, count: boards.length })}
          </span>
          <span className="flex-1" />
          <div className="hidden items-center md:flex">
            {boards.map((each, at) => (
              <button
                aria-current={each.id === board.id ? "true" : undefined}
                aria-label={t("playDot", {
                  number: at + 1,
                  board: boardName(each, t("untitledBoard")),
                })}
                className={cn("group rounded-full p-1", FOCUS_RING)}
                key={each.id}
                onClick={() => onBoard(each.id)}
                type="button"
              >
                <span className="block size-2 rounded-full bg-white/35 group-aria-[current=true]:bg-white" />
              </button>
            ))}
          </div>
          <Button
            aria-label={t("previousBoard")}
            className={DARK_BUTTON}
            disabled={index <= 0}
            onClick={() => go(STEP.previous)}
            size="icon-sm"
            type="button"
            variant="ghost"
          >
            <ChevronLeft aria-hidden />
          </Button>
          <Button
            aria-label={t("nextBoard")}
            className={DARK_BUTTON}
            disabled={index >= boards.length - 1 && exits.length === 0}
            onClick={() => go(STEP.next)}
            size="icon-sm"
            type="button"
            variant="ghost"
          >
            <ChevronRight aria-hidden />
          </Button>
          <Button
            aria-label={t("closePlay")}
            className={DARK_BUTTON}
            onClick={onClose}
            size="icon-sm"
            type="button"
            variant="ghost"
          >
            <X aria-hidden />
          </Button>
        </div>
        <div className="flex min-h-0 flex-1 p-4 md:p-6">
          <BoardFrame
            board={board}
            key={board.id}
            label={t("preview", { board: name })}
            styles={styles}
          />
        </div>
        {exits.length === 0 ? null : (
          <nav
            aria-label={t("nextSteps")}
            className="flex shrink-0 flex-wrap items-center justify-center gap-2 px-4 pb-4"
          >
            {exits.map(({ link, target }) => (
              <Button
                className={DARK_BUTTON}
                key={link.id}
                onClick={() => onBoard(target.id)}
                size="sm"
                type="button"
                variant="ghost"
              >
                {link.label === "" ? boardName(target, t("untitledBoard")) : link.label}
                <ArrowRight aria-hidden />
              </Button>
            ))}
          </nav>
        )}
      </DialogContent>
    </DialogRoot>
  );
}
