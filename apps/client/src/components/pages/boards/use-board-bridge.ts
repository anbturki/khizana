"use client";

import { useEffect, useEffectEvent } from "react";
import { type BoardMessage, parseBoardMessage } from "@/features/pages/canvas-bridge";
import type { BoardFrames } from "./board-frames";

/** Hands every message one of our board frames sends to `onMessage`; drops everything else. */
export function useBoardBridge(
  frames: BoardFrames,
  onMessage: (boardId: string, message: BoardMessage) => void,
): void {
  const receive = useEffectEvent((event: MessageEvent) => {
    const boardId = frames.senderOf(event);
    if (boardId === null) return;
    const message = parseBoardMessage(event.data);
    if (message !== null) onMessage(boardId, message);
  });

  useEffect(() => {
    const listener = (event: MessageEvent) => receive(event);
    window.addEventListener("message", listener);
    return () => window.removeEventListener("message", listener);
  }, []);
}
