"use client";

import { Button, ToggleGroup, ToggleGroupItem } from "@anbase/components";
import { WIDGET_SIZES, type WidgetSize } from "@khizana/shared/host";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import type { FocusRequest } from "@/features/home/widget-focus";
import { useArrangeWidget, useRemoveWidget } from "@/features/home/widget-hooks";
import { MOVE_STEPS, type MoveDirection, stepPosition } from "@/features/home/widget-layout";
import type { HomeWidget } from "@/features/home/widgets-api";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { useWidgetLabel } from "./widget-label";

export interface LayoutEvents {
  readonly moved: (widgetId: string, label: string, position: number, by: MoveDirection) => void;
  readonly resized: (label: string, size: WidgetSize) => void;
  readonly removed: (widgetId: string, label: string) => void;
}

export interface WidgetControlsProps {
  readonly widget: HomeWidget;
  readonly count: number;
  readonly focus: FocusRequest | null;
  readonly events: LayoutEvents;
}

const OPPOSITE = { earlier: "later", later: "earlier" } as const satisfies Record<
  MoveDirection,
  MoveDirection
>;

function isWidgetSize(value: string): value is WidgetSize {
  return WIDGET_SIZES.some((size) => size === value);
}

const MOVE_LABELS = { earlier: "moveEarlier", later: "moveLater" } as const satisfies Record<
  MoveDirection,
  string
>;

/** Puts focus where a finished change asked for it: this widget's group or a move button. */
function useFocusTarget(
  widget: HomeWidget,
  count: number,
  focus: FocusRequest | null,
  busy: boolean,
) {
  const group = useRef<HTMLFieldSetElement>(null);
  const earlier = useRef<HTMLButtonElement>(null);
  const later = useRef<HTMLButtonElement>(null);
  const wanted =
    focus !== null && "widgetId" in focus && focus.widgetId === widget.id ? focus : null;
  const { position } = widget;
  useEffect(() => {
    if (wanted === null || busy) return;
    const { direction } = wanted;
    if (direction === null) {
      group.current?.focus();
      return;
    }
    const target =
      stepPosition(position, count, direction) === null ? OPPOSITE[direction] : direction;
    const buttons = { earlier, later };
    buttons[target].current?.focus();
  }, [wanted, position, count, busy]);
  return { group, buttons: { earlier, later } };
}

/** Customize mode's controls for one widget: buttons, so every change works from the keyboard. */
export function WidgetControls({ widget, count, focus, events }: WidgetControlsProps) {
  const t = useTranslations("home.widgets");
  const { workspace } = useWorkspace();
  const label = useWidgetLabel(widget);
  const arrange = useArrangeWidget(workspace.id);
  const remove = useRemoveWidget(workspace.id);
  const busy = arrange.isPending || remove.isPending;
  const refs = useFocusTarget(widget, count, focus, busy);
  const error = arrange.error ?? remove.error;

  function step(direction: MoveDirection) {
    const position = stepPosition(widget.position, count, direction);
    if (position === null) return;
    arrange.mutate(
      { widgetId: widget.id, position },
      { onSuccess: () => events.moved(widget.id, label, position, direction) },
    );
  }

  function onSize(value: string) {
    if (!isWidgetSize(value) || value === widget.size) return;
    arrange.mutate(
      { widgetId: widget.id, size: value },
      { onSuccess: () => events.resized(label, value) },
    );
  }

  function moveButton(direction: MoveDirection) {
    const Icon = MOVE_STEPS[direction] < 0 ? ArrowUp : ArrowDown;
    return (
      <Button
        aria-label={t(MOVE_LABELS[direction], { name: label })}
        disabled={stepPosition(widget.position, count, direction) === null || busy}
        onClick={() => step(direction)}
        ref={refs.buttons[direction]}
        size="icon"
        type="button"
        variant="ghost"
      >
        <Icon aria-hidden />
      </Button>
    );
  }

  return (
    <fieldset
      aria-label={label}
      className="m-0 flex min-w-0 flex-wrap items-center gap-2 rounded-2xl border-0 bg-muted px-3 py-2 outline-none"
      ref={refs.group}
      tabIndex={-1}
    >
      <span className="min-w-0 flex-1 truncate font-medium text-sm">{label}</span>
      {moveButton("earlier")}
      {moveButton("later")}
      <ToggleGroup
        aria-label={t("sizeOf", { name: label })}
        onValueChange={onSize}
        size="sm"
        type="single"
        value={widget.size}
      >
        {WIDGET_SIZES.map((size) => (
          <ToggleGroupItem
            aria-label={t(`sizes.${size}`)}
            disabled={!widget.sizes.includes(size) || busy}
            key={size}
            value={size}
          >
            {t(`sizeShort.${size}`)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <Button
        aria-label={t("removeNamed", { name: label })}
        disabled={busy}
        onClick={() =>
          remove.mutate(widget.id, { onSuccess: () => events.removed(widget.id, label) })
        }
        size="icon"
        type="button"
        variant="ghost"
      >
        <X aria-hidden />
      </Button>
      {error === null ? null : (
        <p className="w-full text-destructive text-xs" role="alert">
          {error.message}
        </p>
      )}
    </fieldset>
  );
}
