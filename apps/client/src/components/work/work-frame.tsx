"use client";

import type { ReactNode } from "react";
import { AppFrame } from "@/components/app-frame/app-frame";
import { WorkApp } from "./work-app";

export function WorkFrame({ children }: { children: ReactNode }) {
  return (
    <AppFrame>
      <WorkApp>{children}</WorkApp>
    </AppFrame>
  );
}
