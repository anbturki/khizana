"use client";

import { Button, Popover, PopoverContent, PopoverTrigger } from "@anbase/components";
import { Info } from "lucide-react";
import { type PointerEvent, type ReactNode, useRef, useState } from "react";

const MOUSE = "mouse";

export interface InfoTipProps {
  /** The trigger's accessible name, such as "About statuses". */
  readonly label: string;
  readonly children: ReactNode;
}

/** A small info icon whose details open on mouse hover, and on tap, click or Enter otherwise. */
export function InfoTip({ label, children }: InfoTipProps) {
  const [open, setOpen] = useState(false);
  const hovering = useRef(false);
  const hover = (next: boolean) => (event: PointerEvent) => {
    if (event.pointerType !== MOUSE) return;
    hovering.current = next;
    setOpen(next);
  };
  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger asChild>
        <Button
          aria-label={label}
          className="-my-1 text-muted-foreground hover:text-foreground"
          onClick={(event) => {
            // Hover already opened it; a click must not toggle it shut under the pointer.
            if (hovering.current) event.preventDefault();
          }}
          onPointerEnter={hover(true)}
          onPointerLeave={hover(false)}
          size="icon-xs"
          type="button"
          variant="ghost"
        >
          <Info aria-hidden className="size-3.5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-64 max-w-[calc(100vw-2rem)] p-3 text-xs leading-relaxed"
        collisionPadding={16}
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}
