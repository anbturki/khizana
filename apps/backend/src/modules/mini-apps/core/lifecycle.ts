import { ConflictError, NotFoundError } from "@anbase/errors";
import type { InstallationStatus } from "@khizana/shared/host";

export const LIFECYCLE_COMMANDS = [
  "install",
  "enable",
  "disable",
  "uninstall",
  "purge",
  "cancel_purge",
] as const;
export type LifecycleCommand = (typeof LIFECYCLE_COMMANDS)[number];

export const TRANSITION_KINDS = {
  to: "to",
  noChange: "no_change",
  conflict: "conflict",
  notFound: "not_found",
} as const;

export type Transition =
  | { readonly kind: typeof TRANSITION_KINDS.to; readonly status: InstallationStatus }
  | { readonly kind: typeof TRANSITION_KINDS.noChange }
  | { readonly kind: typeof TRANSITION_KINDS.conflict }
  | { readonly kind: typeof TRANSITION_KINDS.notFound };

const NO_INSTALLATION = "none";
type TransitionFrom = InstallationStatus | typeof NO_INSTALLATION;
type TransitionTable = Readonly<
  Record<TransitionFrom, Readonly<Record<LifecycleCommand, Transition>>>
>;

const to = (status: InstallationStatus): Transition => ({ kind: TRANSITION_KINDS.to, status });
const NO_CHANGE: Transition = { kind: TRANSITION_KINDS.noChange };
const CONFLICT: Transition = { kind: TRANSITION_KINDS.conflict };
const NOT_FOUND: Transition = { kind: TRANSITION_KINDS.notFound };

// Purging needs an uninstalled app, so data is never wiped from an app still in use.
const TRANSITIONS: TransitionTable = {
  [NO_INSTALLATION]: {
    install: to("installed"),
    enable: NOT_FOUND,
    disable: NOT_FOUND,
    uninstall: NOT_FOUND,
    purge: NOT_FOUND,
    cancel_purge: NOT_FOUND,
  },
  installed: {
    install: CONFLICT,
    enable: NO_CHANGE,
    disable: to("disabled"),
    uninstall: to("uninstalled"),
    purge: CONFLICT,
    cancel_purge: CONFLICT,
  },
  disabled: {
    install: CONFLICT,
    enable: to("installed"),
    disable: NO_CHANGE,
    uninstall: to("uninstalled"),
    purge: CONFLICT,
    cancel_purge: CONFLICT,
  },
  uninstalled: {
    install: to("installed"),
    enable: CONFLICT,
    disable: CONFLICT,
    uninstall: NO_CHANGE,
    purge: to("purge_pending"),
    cancel_purge: NO_CHANGE,
  },
  purge_pending: {
    install: to("installed"),
    enable: CONFLICT,
    disable: CONFLICT,
    uninstall: NO_CHANGE,
    purge: NO_CHANGE,
    cancel_purge: to("uninstalled"),
  },
  purged: {
    install: to("installed"),
    enable: CONFLICT,
    disable: CONFLICT,
    uninstall: NO_CHANGE,
    purge: NO_CHANGE,
    cancel_purge: CONFLICT,
  },
};

export function transition(
  current: InstallationStatus | null,
  command: LifecycleCommand,
): Transition {
  return TRANSITIONS[current ?? NO_INSTALLATION][command];
}

/** The next status, or null for no change; a conflict or a missing installation throws. */
export function nextStatus(step: Transition): InstallationStatus | null {
  switch (step.kind) {
    case TRANSITION_KINDS.to:
      return step.status;
    case TRANSITION_KINDS.noChange:
      return null;
    case TRANSITION_KINDS.conflict:
      throw new ConflictError("The app is not in a state that allows this.");
    case TRANSITION_KINDS.notFound:
      throw new NotFoundError();
  }
}
