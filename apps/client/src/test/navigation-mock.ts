import { mock } from "bun:test";
import { useSyncExternalStore } from "react";

let pathname = "/";

/** Sets the path usePathname reports; next/navigation has no router outside a Next request. */
export function setPathname(next: string): void {
  pathname = next;
}

const pushed: string[] = [];
const listeners = new Set<() => void>();
const notify = () => {
  for (const listener of listeners) listener();
};

// Next patches the history methods so useSearchParams follows them, except for a state that
// carries its own __NA marker (app-router.js); this stands in for that, marker rule included.
interface NextHistoryState {
  readonly __NA?: boolean;
  readonly _N?: boolean;
}
const originalPush = window.history.pushState.bind(window.history);
const originalReplace = window.history.replaceState.bind(window.history);

function carriesNextMarker(data: NextHistoryState | null): boolean {
  return data?.__NA === true || data?._N === true;
}

function withNextMarker(data: NextHistoryState | null): NextHistoryState {
  const current: NextHistoryState | null = window.history.state;
  return { ...data, __NA: current?.__NA };
}

window.history.pushState = (
  data: NextHistoryState | null,
  unused: string,
  url?: string | URL | null,
) => {
  if (carriesNextMarker(data)) {
    originalPush(data, unused, url);
    return;
  }
  originalPush(withNextMarker(data), unused, url);
  notify();
};
window.history.replaceState = (
  data: NextHistoryState | null,
  unused: string,
  url?: string | URL | null,
) => {
  if (carriesNextMarker(data)) {
    originalReplace(data, unused, url);
    return;
  }
  originalReplace(withNextMarker(data), unused, url);
  notify();
};
window.addEventListener("popstate", notify);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function useSearchParams(): URLSearchParams {
  const search = useSyncExternalStore(subscribe, () => window.location.search);
  return new URLSearchParams(search);
}

/** Puts the test at `url` with a fresh history entry, as a shared link would. */
export function visit(url: string): void {
  pushed.length = 0;
  originalReplace({ __NA: true }, "", url);
  notify();
}

const noop = () => {};
const router = {
  push: (href: string) => pushed.push(href),
  replace: noop,
  refresh: noop,
  back: noop,
  forward: noop,
  prefetch: noop,
};

/** Hrefs the code under test navigated to through the router. */
export function routerPushes(): string[] {
  return pushed;
}

const real = await import("next/navigation");
mock.module("next/navigation", () => ({
  ...real,
  usePathname: () => pathname,
  useRouter: () => router,
  useSearchParams,
}));
