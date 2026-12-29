"use client";

import { SheetContent, SheetRoot, SheetTitle } from "@anbase/components";
import { cn } from "@anbase/ui";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import type { AppOption, AppOptionId } from "@/features/apps/app-options";
import { OptionRow } from "./option-row";

export interface OptionsSheetProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly options: readonly AppOption[];
  readonly appName: string;
  readonly canManage: boolean;
  readonly label: string;
  readonly onChoose: (id: AppOptionId) => void;
}

/** The phone's bottom sheet: the same options as the popover, each at least 56px tall. */
export function OptionsSheet({
  open,
  onClose,
  options,
  appName,
  canManage,
  label,
  onChoose,
}: OptionsSheetProps) {
  return (
    <SheetRoot onOpenChange={(next) => next || onClose()} open={open}>
      <SheetContent
        className="gap-1 rounded-t-[1.75rem] border-x border-t bg-card px-4 shadow-(--shadow-float) pt-3 pb-[max(1.75rem,env(safe-area-inset-bottom))]"
        showCloseButton={false}
        side="bottom"
      >
        <span aria-hidden className="mb-2 h-1 w-10 self-center rounded-full bg-border" />
        <SheetTitle className="sr-only">{label}</SheetTitle>
        {options.map((option) => (
          <button
            aria-disabled={option.locked}
            className={cn(
              "flex min-h-14 w-full items-start gap-3.5 rounded-2xl p-3 hover:bg-muted aria-disabled:hover:bg-transparent",
              FOCUS_RING,
            )}
            key={option.id}
            onClick={() => {
              if (!option.locked) onChoose(option.id);
            }}
            type="button"
          >
            <OptionRow appName={appName} canManage={canManage} option={option} />
          </button>
        ))}
      </SheetContent>
    </SheetRoot>
  );
}
