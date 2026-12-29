"use client";

import {
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogRoot,
  DialogTitle,
} from "@anbase/components";
import { cn } from "@anbase/ui";
import type { ReactNode } from "react";

// A full-height sheet on a phone, a centred dialog bounded by the window from `sm` up; the
// floating layer keeps its border and shadow. No viewport units: `inset-0` fills the window.
const CONTENT_CLASS = cn(
  "flex flex-col gap-4 overflow-hidden bg-card shadow-(--shadow-float)",
  "max-sm:inset-0 max-sm:top-0 max-sm:left-0 max-sm:h-full max-sm:max-w-none",
  "max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none",
  "sm:max-h-[calc(100%-3rem)]",
);

export interface PanelProps {
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly onClose: () => void;
  readonly children: ReactNode;
  readonly footer?: ReactNode;
  readonly wide?: boolean;
  /** Hides the title visually when the body already shows it. */
  readonly hideTitle?: boolean;
}

export function Panel({
  title,
  description,
  onClose,
  children,
  footer,
  wide = false,
  hideTitle = false,
}: PanelProps) {
  return (
    <DialogRoot onOpenChange={(open) => open || onClose()} open>
      <DialogContent
        aria-describedby={undefined}
        className={cn(CONTENT_CLASS, wide ? "sm:max-w-2xl" : "sm:max-w-lg")}
      >
        <DialogTitle className={cn("pr-8 font-semibold text-base", hideTitle && "sr-only")}>
          {title}
        </DialogTitle>
        {description === undefined ? null : (
          <DialogDescription className="text-sm">{description}</DialogDescription>
        )}
        <DialogBody className="content-start gap-4 pb-1">{children}</DialogBody>
        {footer === undefined ? null : (
          <div className="flex flex-wrap justify-end gap-2">{footer}</div>
        )}
      </DialogContent>
    </DialogRoot>
  );
}
