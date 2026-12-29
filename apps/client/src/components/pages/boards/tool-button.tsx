"use client";

import { Button } from "@anbase/components";
import type { MouseEvent, ReactNode } from "react";

/** A floating bar on the stage: border and shadow, since it sits over the boards. */
export const FLOATING_BAR =
  "absolute bottom-3 z-10 flex items-center gap-0.5 rounded-[14px] border border-border bg-card p-1.5 shadow-(--shadow-menu) md:bottom-4";
export const TOOL_BUTTON = "rounded-lg aria-pressed:bg-accent aria-pressed:text-primary-text";

/**
 * A pointer press on a floating bar leaves focus where it was, so a held Space pans the stage
 * instead of pressing the button clicked last (Fit, Undo) again.
 */
export function keepStageFocus(event: MouseEvent) {
  event.preventDefault();
}

export function ToolSeparator() {
  return <span aria-hidden className="mx-1 h-5 w-px bg-divider" />;
}

interface ToolButtonProps {
  readonly label: string;
  readonly disabled?: boolean;
  readonly pressed?: boolean;
  readonly onClick: () => void;
  readonly children: ReactNode;
}

export function ToolButton({ label, disabled, pressed, onClick, children }: ToolButtonProps) {
  return (
    <Button
      aria-label={label}
      aria-pressed={pressed}
      className={TOOL_BUTTON}
      disabled={disabled}
      onClick={onClick}
      size="icon-sm"
      title={label}
      type="button"
      variant="ghost"
    >
      {children}
    </Button>
  );
}
