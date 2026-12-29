"use client";

import { useEffect, useState } from "react";
import { secondsUntil } from "./link-code";

const TICK_MS = 1000;

/** Seconds left until `until`, ticking each second and stopping at zero. */
export function useSecondsLeft(until: string): number {
  const [now, setNow] = useState(() => Date.now());
  const remaining = secondsUntil(until, now);

  useEffect(() => {
    if (remaining === 0) return;
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, [remaining]);

  return remaining;
}
