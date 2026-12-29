"use client";

import { type RefObject, useEffect } from "react";

const SHORTCUT_KEY = "/";

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return target.closest("input, textarea, select") !== null;
}

/** `/` anywhere outside a text field moves the caret into the page's filter field. */
export function useSlashFocus(field: RefObject<HTMLInputElement | null>): void {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== SHORTCUT_KEY || event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTyping(event.target) || field.current === null) return;
      event.preventDefault();
      field.current.focus();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [field]);
}
