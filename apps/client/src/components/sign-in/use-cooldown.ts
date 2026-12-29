"use client";

import { useEffect, useState } from "react";

const TICK_MS = 1000;

/** Seconds left before an action may repeat; the countdown starts on mount and on `restart`. */
export function useCooldown(seconds: number) {
  const [endsAt, setEndsAt] = useState(() => Date.now() + seconds * TICK_MS);
  const [now, setNow] = useState(() => Date.now());
  const remaining = Math.max(0, Math.ceil((endsAt - now) / TICK_MS));

  useEffect(() => {
    if (remaining === 0) return;
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, [remaining]);

  const restart = () => {
    const started = Date.now();
    setNow(started);
    setEndsAt(started + seconds * TICK_MS);
  };

  return { remaining, restart };
}
