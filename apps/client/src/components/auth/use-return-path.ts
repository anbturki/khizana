"use client";

import { resolveRedirect, useAuthConfig } from "@anbase/auth-ui";
import { useSyncExternalStore } from "react";

const noSubscription = () => () => {};
const browserHref = () => window.location.href;
const serverHref = () => null;

/** The safe path to land on after signing in, from the page's return parameter. */
export function useReturnPath(): string {
  const { redirect } = useAuthConfig();
  const href = useSyncExternalStore(noSubscription, browserHref, serverHref);
  if (href === null) return redirect.fallback;
  return resolveRedirect(redirect, new URL(href));
}
