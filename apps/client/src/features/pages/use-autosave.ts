"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { bodyPatch, conflictVersion, type PageBodyValue, pagesApi } from "./api";
import { pageKeys } from "./hooks";

export const SAVE_STATES = ["idle", "pending", "saving", "saved", "conflict", "failed"] as const;
export type SaveState = (typeof SAVE_STATES)[number];
export const SAVE_STATE = {
  idle: "idle",
  pending: "pending",
  saving: "saving",
  saved: "saved",
  conflict: "conflict",
  failed: "failed",
} as const satisfies Record<SaveState, SaveState>;
export const AUTOSAVE_DELAY_MS = 800;

export interface AutosaveOptions {
  readonly workspaceId: string;
  readonly pageId: string;
  readonly docVersion: number;
  /** Turning this off saves at once, without waiting for the pause. */
  readonly editing?: boolean;
  readonly delayMs?: number;
}

export interface Autosave {
  readonly state: SaveState;
  /** Queues `body`; the save runs once typing pauses. */
  readonly schedule: (body: PageBodyValue) => void;
  /** After a conflict: writes this body over the newer one the server holds. */
  readonly keepMine: () => void;
  /** After a failed save: tries the same body again. */
  readonly retry: () => void;
}

/** Saves a page body after each pause in typing, by `docVersion`, and stops on a conflict. */
export function useAutosave(options: AutosaveOptions): Autosave {
  const { workspaceId, pageId, editing = true, delayMs = AUTOSAVE_DELAY_MS } = options;
  const [state, setState] = useState<SaveState>(SAVE_STATE.idle);
  const version = useRef(options.docVersion);
  const pending = useRef<PageBodyValue | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saving = useRef(false);
  const serverVersion = useRef<number | null>(null);
  const queryClient = useQueryClient();

  async function save(): Promise<void> {
    const body = pending.current;
    if (body === null || saving.current || serverVersion.current !== null) return;
    pending.current = null;
    saving.current = true;
    setState(SAVE_STATE.saving);
    const response = await pagesApi.update(workspaceId, pageId, bodyPatch(body, version.current));
    saving.current = false;
    if (response.data !== null) {
      version.current = response.data.docVersion;
      queryClient.setQueryData(pageKeys.detail(pageId), response.data);
      setState(pending.current === null ? SAVE_STATE.saved : SAVE_STATE.pending);
      if (pending.current !== null) void save();
      return;
    }
    pending.current ??= body;
    serverVersion.current = conflictVersion(response);
    setState(serverVersion.current === null ? SAVE_STATE.failed : SAVE_STATE.conflict);
  }

  function schedule(body: PageBodyValue): void {
    pending.current = body;
    if (serverVersion.current !== null) return;
    setState(SAVE_STATE.pending);
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = setTimeout(() => void save(), delayMs);
  }

  function keepMine(): void {
    if (serverVersion.current === null) return;
    version.current = serverVersion.current;
    serverVersion.current = null;
    void save();
  }

  const flush = useEffectEvent(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    void save();
  });

  // Leaving the page must not drop the last pause's worth of typing.
  useEffect(() => () => flush(), []);
  useEffect(() => {
    if (!editing) flush();
  }, [editing]);

  // The browser cancels a request that is still running when the tab closes, so it asks first.
  const guard = useEffectEvent((event: BeforeUnloadEvent) => {
    if (pending.current === null && !saving.current) return;
    flush();
    event.preventDefault();
  });
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => guard(event);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  return { state, schedule, keepMine, retry: () => void save() };
}
