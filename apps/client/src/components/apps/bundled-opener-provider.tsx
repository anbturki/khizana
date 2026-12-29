"use client";

import type { ReactNode } from "react";
import { AppOpenerProvider } from "@/features/apps/app-opener";
import { openBundledApp } from "@/features/apps/bundled-opener";

export function BundledOpenerProvider({ children }: { children: ReactNode }) {
  return <AppOpenerProvider value={openBundledApp}>{children}</AppOpenerProvider>;
}
