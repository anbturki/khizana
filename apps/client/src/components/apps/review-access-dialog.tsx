"use client";

import { DialogContent, DialogRoot } from "@anbase/components";
import type { CatalogEntry, Installation } from "@/features/apps/api";
import { ReviewAccessBody } from "./review/review-access-body";

// Full screen on a phone; a centred dialog capped to the viewport on wider screens. Inset and
// auto margins centre it without transforms or viewport units. The vendored content keeps its border.
const CONTENT_CLASS =
  "inset-0 flex max-w-none translate-x-0 translate-y-0 flex-col gap-0 outline-none rounded-none bg-background p-0 shadow-(--shadow-float) md:inset-x-0 md:inset-y-6 md:mx-auto md:my-auto md:h-fit md:max-h-[calc(100%-3rem)] md:max-w-[35rem] md:gap-5 md:rounded-3xl md:bg-card md:p-7";

export interface ReviewAccessDialogProps {
  readonly entry: CatalogEntry;
  readonly installation: Installation;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}

/** What an app can reach: required permissions marked granted or new, optional ones to tick. */
export function ReviewAccessDialog({
  entry,
  installation,
  open,
  onOpenChange,
}: ReviewAccessDialogProps) {
  return (
    <DialogRoot onOpenChange={onOpenChange} open={open}>
      <DialogContent className={CONTENT_CLASS} showCloseButton={false}>
        <ReviewAccessBody
          entry={entry}
          installation={installation}
          onDone={() => onOpenChange(false)}
        />
      </DialogContent>
    </DialogRoot>
  );
}
