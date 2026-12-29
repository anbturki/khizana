"use client";

import { cn } from "@anbase/ui";
import { ChevronLeft } from "lucide-react";
import type { Ref } from "react";
import { FOCUS_RING } from "@/components/layout/focus-ring";

export interface TelegramPaneHeaderProps {
  readonly headingId: string;
  readonly headingRef: Ref<HTMLHeadingElement>;
  readonly title: string;
  readonly description: string;
  readonly backLabel: string;
  readonly onBack: () => void;
}

/** Wide screens step back from here; a phone's dialog header already carries Back and the title. */
export function TelegramPaneHeader({
  headingId,
  headingRef,
  title,
  description,
  backLabel,
  onBack,
}: TelegramPaneHeaderProps) {
  return (
    <div className="flex items-start gap-3">
      <button
        aria-label={backLabel}
        className={cn("hidden rounded-xl bg-background p-2.5 md:flex", FOCUS_RING)}
        onClick={onBack}
        type="button"
      >
        <ChevronLeft aria-hidden className="size-[18px] rtl:rotate-180" />
      </button>
      <div className="grid min-w-0 flex-1 gap-1">
        <h2
          className="sr-only font-semibold text-[1.375rem] tracking-tight outline-none md:not-sr-only"
          id={headingId}
          ref={headingRef}
          tabIndex={-1}
        >
          {title}
        </h2>
        <p className="text-muted-foreground text-sm md:mt-1">{description}</p>
      </div>
    </div>
  );
}
