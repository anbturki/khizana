"use client";

import { createContext, type ReactNode, useContext } from "react";

/** Where an app opens as its own page; null when no host route mounts it. */
export type AppOpener = (slug: string, app: string) => string | null;

const NOTHING_OPENS: AppOpener = () => null;

const AppOpenerContext = createContext<AppOpener>(NOTHING_OPENS);

export function AppOpenerProvider({ value, children }: { value: AppOpener; children: ReactNode }) {
  return <AppOpenerContext.Provider value={value}>{children}</AppOpenerContext.Provider>;
}

export function useAppOpener(): AppOpener {
  return useContext(AppOpenerContext);
}
