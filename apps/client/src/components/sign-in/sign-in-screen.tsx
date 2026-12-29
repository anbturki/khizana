"use client";

import type { AuthMethod } from "@khizana/shared/schemas";
import { screenMethodsFor } from "@/features/session/sign-in-methods";
import { NoEmailCard } from "./no-email-card";
import { SignInMethodsScope } from "./sign-in-methods-scope";
import { SignInPanel } from "./sign-in-panel";

export interface SignInScreenProps {
  /** What the api has switched on, in its order. */
  readonly methods: readonly AuthMethod[];
}

export function SignInScreen({ methods }: SignInScreenProps) {
  const screenMethods = screenMethodsFor(methods);
  if (screenMethods.length === 0) return <NoEmailCard />;
  return (
    <SignInMethodsScope methods={screenMethods}>
      <SignInPanel />
    </SignInMethodsScope>
  );
}
