"use client";

import { useSyncExternalStore } from "react";
import { type DayPeriod, dayPeriod } from "./greeting";

const noSubscription = () => () => {};
const browserPeriod = () => dayPeriod(new Date().getHours());
const serverPeriod = () => null;

/** The part of the day where the browser is; null during the server render, which has no time zone for the user. */
export function useDayPeriod(): DayPeriod | null {
  return useSyncExternalStore(noSubscription, browserPeriod, serverPeriod);
}
