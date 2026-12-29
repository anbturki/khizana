"use client";

import { DialogContent, DialogRoot } from "@anbase/components";
import { AddAppsBody, type AddAppsBodyProps } from "./add-apps-body";

// A full-height sheet from the bottom on a phone; on wider screens a wide dialog filling the
// height left inside a 3rem margin. Insets and auto margins place it, with no viewport units.
// The vendored content keeps its border; the shadow is the floating-layer token.
const CONTENT_CLASS =
  "inset-x-0 top-12 bottom-0 flex max-w-none translate-x-0 translate-y-0 flex-col gap-0 outline-none overflow-hidden rounded-none rounded-t-[1.75rem] border-b-0 bg-card p-0 pt-2.5 shadow-(--shadow-float) md:inset-12 md:mx-auto md:max-w-[65rem] md:rounded-[1.75rem] md:border-b md:pt-0";

export interface AddAppsDialogProps extends AddAppsBodyProps {
  readonly onClose: () => void;
}

export function AddAppsDialog({ selected, onSelect, onClose }: AddAppsDialogProps) {
  return (
    <DialogRoot onOpenChange={(open) => open || onClose()} open>
      <DialogContent aria-describedby={undefined} className={CONTENT_CLASS} showCloseButton={false}>
        <span
          aria-hidden
          className="mb-2.5 h-1 w-10 shrink-0 self-center rounded-full bg-border md:hidden"
        />
        <AddAppsBody onSelect={onSelect} selected={selected} />
      </DialogContent>
    </DialogRoot>
  );
}
