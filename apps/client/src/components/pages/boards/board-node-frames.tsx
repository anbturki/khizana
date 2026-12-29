"use client";

import type { Board } from "@khizana/shared/host";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { HOST_MESSAGE } from "@/features/pages/canvas-bridge";
import { useCanvasNodeContext } from "./board-frames";
import { boardSrcdoc, createNonce, editableBoardSrcdoc } from "./board-srcdoc";

// Never allow-same-origin: with scripts on, that would let board markup reach the host page.
const SCRIPTS_ONLY = "allow-scripts";
const NO_CAPABILITIES = "";
const FRAME_CLASS = "block border-0 bg-white";
// React Flow skips drag, pan and wheel handling on elements with these classes.
const INTERACTIVE_FRAME = "nodrag nopan nowheel";

export interface BoardNodeFrameProps {
  readonly board: Board;
  readonly styles: string;
  readonly label: string;
}

/** A board on the read-only stage: the same empty sandbox as everywhere it is only shown. */
export function StaticBoardFrame({ board, styles, label }: BoardNodeFrameProps) {
  return (
    <iframe
      className={`${FRAME_CLASS} pointer-events-none`}
      height={board.h}
      referrerPolicy="no-referrer"
      sandbox={NO_CAPABILITIES}
      srcDoc={boardSrcdoc(styles, board.html)}
      tabIndex={-1}
      title={label}
      width={board.w}
    />
  );
}

const noSubscription = () => () => {};
const inBrowser = () => true;
const onServer = () => false;

interface FrameDocument {
  readonly styles: string;
  readonly html: string;
  readonly token: string;
  readonly srcdoc: string;
}

function frameDocument(styles: string, html: string): FrameDocument {
  const token = createNonce();
  return { styles, html, token, srcdoc: editableBoardSrcdoc(styles, html, token) };
}

export interface LiveBoardFrameProps extends BoardNodeFrameProps {
  /** Element mode: the frame takes the pointer and the bridge reports what is clicked. */
  readonly editing: boolean;
}

/** A board in the editor, running only the bridge script under a fresh nonce per document. */
export function LiveBoardFrame({ board, styles, label, editing }: LiveBoardFrameProps) {
  const { frames } = useCanvasNodeContext();
  const ref = useRef<HTMLIFrameElement>(null);
  const hydrated = useSyncExternalStore(noSubscription, inBrowser, onServer);
  // State, not a memo: React may drop a memo, and a new nonce would reload the frame. Made only
  // in the browser, since a server-rendered nonce would not match the one registered here.
  const [frame, setFrame] = useState<FrameDocument | null>(null);
  const stale = frame === null || frame.styles !== styles || frame.html !== board.html;
  if (hydrated && stale) setFrame(frameDocument(styles, board.html));
  const token = frame?.token;

  // Registered before the new document can load, so its first message already resolves.
  useLayoutEffect(() => {
    const target = ref.current?.contentWindow;
    if (target === null || target === undefined || token === undefined) return;
    frames.register(board.id, target, token);
    return () => frames.unregister(board.id, target);
  }, [frames, board.id, token]);

  useEffect(() => {
    frames.post(board.id, { type: HOST_MESSAGE.mode, editing });
  }, [frames, board.id, editing]);

  return (
    <iframe
      className={
        editing ? `${FRAME_CLASS} ${INTERACTIVE_FRAME}` : `${FRAME_CLASS} pointer-events-none`
      }
      height={board.h}
      ref={ref}
      referrerPolicy="no-referrer"
      sandbox={SCRIPTS_ONLY}
      srcDoc={frame?.srcdoc}
      tabIndex={editing ? 0 : -1}
      title={label}
      width={board.w}
    />
  );
}
