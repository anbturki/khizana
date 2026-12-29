"use client";

import type { Board } from "@khizana/shared/host";
import { boardSrcdoc } from "./board-srcdoc";
import { useFitScale } from "./use-fit-scale";

// An empty sandbox: an opaque origin with no scripts, popups, forms, top navigation or same-origin
// access. Scripts stay off because the markup is untrusted; even inside the sandbox a script could
// fake host UI or beacon out, and the board needs none to show a static design.
const NO_CAPABILITIES = "";

export interface BoardFrameProps {
  readonly board: Pick<Board, "w" | "h" | "html">;
  readonly styles: string;
  /** Names the frame for assistive tech, e.g. "Preview of the Landing board". */
  readonly label: string;
}

/** One board, drawn in a sandboxed frame at its own size and scaled down to fit its box. */
export function BoardFrame({ board, styles, label }: BoardFrameProps) {
  const { ref, scale } = useFitScale(board.w, board.h);
  return (
    <div className="flex min-h-0 min-w-0 flex-1 items-center justify-center" ref={ref}>
      {scale > 0 ? (
        <div
          className="overflow-hidden rounded-lg bg-white shadow-sm"
          style={{ width: board.w * scale, height: board.h * scale }}
        >
          <iframe
            className="origin-top-left border-0"
            height={board.h}
            referrerPolicy="no-referrer"
            sandbox={NO_CAPABILITIES}
            srcDoc={boardSrcdoc(styles, board.html)}
            style={{ transform: `scale(${scale})` }}
            title={label}
            width={board.w}
          />
        </div>
      ) : null}
    </div>
  );
}
