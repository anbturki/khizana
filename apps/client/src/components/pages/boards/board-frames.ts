"use client";

import { createContext, useContext } from "react";
import { BOARD_CHANNEL, type HostMessage, messageToken } from "@/features/pages/canvas-bridge";
import type { DrawnArea, InsertKind } from "@/features/pages/canvas-insert";

interface FrameEntry {
  readonly window: Window;
  readonly token: string;
}

/** The live board frames by board id, with the token each one's current document holds. */
export class BoardFrames {
  private readonly frames = new Map<string, FrameEntry>();

  register(boardId: string, window: Window, token: string): void {
    this.frames.set(boardId, { window, token });
  }

  unregister(boardId: string, window: Window): void {
    if (this.frames.get(boardId)?.window === window) this.frames.delete(boardId);
  }

  /**
   * The board a message came from: an opaque-origin frame of ours, carrying that frame's current
   * token. Anything else, including our own frame's earlier document, resolves to null.
   */
  senderOf(event: MessageEvent): string | null {
    if (event.origin !== "null") return null;
    const token = messageToken(event.data);
    for (const [boardId, entry] of this.frames) {
      if (entry.window === event.source && entry.token === token) return boardId;
    }
    return null;
  }

  post(boardId: string, message: HostMessage): void {
    const entry = this.frames.get(boardId);
    entry?.window.postMessage({ ...message, ch: BOARD_CHANNEL, token: entry.token }, "*");
  }
}

export interface CanvasNodeServices {
  readonly frames: BoardFrames;
  /** Records the content before a drag or resize, so one undo reverts the whole gesture. */
  readonly checkpoint: () => void;
  /** A new element drawn inside a board with one of the draw tools. */
  readonly draw: (boardId: string, kind: InsertKind, area: DrawnArea) => void;
  /** A note's text as typed on the stage. */
  readonly writeNote: (noteId: string, text: string) => void;
  /** The note open for typing was left. */
  readonly stopTyping: () => void;
}

export const CanvasNodeContext = createContext<CanvasNodeServices | null>(null);

export function useCanvasNodeContext(): CanvasNodeServices {
  const context = useContext(CanvasNodeContext);
  if (context === null) throw new Error("A board node renders only inside the canvas stage.");
  return context;
}
