"use client";

import { type RefObject, useEffect, useRef, useState } from "react";

interface Size {
  readonly width: number;
  readonly height: number;
}

export interface FitScale {
  readonly ref: RefObject<HTMLDivElement | null>;
  /** How far the frame shrinks to fit the box; never above 1, 0 until the box is measured. */
  readonly scale: number;
}

/** Fits a `w` by `h` frame inside the element `ref` lands on, following that element's size. */
export function useFitScale(w: number, h: number): FitScale {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Size>({ width: 0, height: 0 });

  useEffect(() => {
    const element = ref.current;
    if (element === null) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry !== undefined) setBox(entry.contentRect);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return { ref, scale: Math.min(1, box.width / w, box.height / h) };
}
