"use client";

import { AuthConfigProvider, AuthPortProvider as PortProvider } from "@anbase/auth-ui";
import type { ReactNode } from "react";
import { authConfig } from "../lib/auth-config";
import { authPort } from "../lib/auth-port";

export function AuthPortProvider({ children }: { children: ReactNode }) {
  return (
    <PortProvider value={authPort}>
      <AuthConfigProvider value={authConfig}>{children}</AuthConfigProvider>
    </PortProvider>
  );
}
