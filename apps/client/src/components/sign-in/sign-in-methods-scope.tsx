"use client";

import { AuthConfigProvider, type AuthMethod, useAuthConfig } from "@anbase/auth-ui";
import type { ReactNode } from "react";

export interface SignInMethodsScopeProps {
  readonly methods: readonly AuthMethod[];
  readonly children: ReactNode;
}

/** Narrows every sign-in control below it to `methods`; the rest of the auth config is inherited. */
export function SignInMethodsScope({ methods, children }: SignInMethodsScopeProps) {
  const config = useAuthConfig();
  return <AuthConfigProvider value={{ ...config, methods }}>{children}</AuthConfigProvider>;
}
