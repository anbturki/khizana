"use client";

import { type RefObject, useEffect, useRef } from "react";

/**
 * Moves focus to `target` when `value` changes from one known value to another, so a view that
 * swaps its content (and the focused control with it) leaves focus somewhere meaningful.
 * The first load, from undefined, leaves focus alone.
 */
export function useFocusOnChange<T>(value: T | undefined, target: RefObject<HTMLElement | null>) {
  const previous = useRef(value);

  useEffect(() => {
    const before = previous.current;
    previous.current = value;
    const settledChange = before !== undefined && value !== undefined && before !== value;
    if (settledChange) target.current?.focus();
  }, [value, target]);
}
