"use client";

import { useEffect, useEffectEvent } from "react";

export interface KeyPress {
  readonly key: string;
  /** Cmd on macOS, Ctrl elsewhere. */
  readonly meta: boolean;
  readonly shift: boolean;
}

const TYPING_TARGETS = "input, textarea, select, [contenteditable], [role=dialog]";

function typingIn(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(TYPING_TARGETS) !== null;
}

/**
 * The canvas's shortcuts while it is on screen, except while a field or a dialog has focus.
 * `onKey` says whether it used the key, so the browser's own action is held back only then.
 */
export function useCanvasKeys(onKey: (press: KeyPress) => boolean): void {
  const handle = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.altKey || typingIn(event.target)) return;
    const press = { key: event.key, meta: event.metaKey || event.ctrlKey, shift: event.shiftKey };
    if (onKey(press)) event.preventDefault();
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => handle(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
}
