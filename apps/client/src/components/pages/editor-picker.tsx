"use client";

import { cn } from "@anbase/ui";
import type { Editor } from "@tiptap/core";
import type { LucideIcon } from "lucide-react";
import { type RefObject, useEffect, useId, useLayoutEffect, useState } from "react";
import type { SlashQuery } from "@/features/pages/slash";

/** A key the editor hands the open picker first; true means the picker used it. */
export type PickerKeyHandler = (event: KeyboardEvent) => boolean;

export interface PickerOption {
  readonly id: string;
  readonly label: string;
  /** An icon, or a character such as an emoji drawn in its place. */
  readonly icon: LucideIcon | string;
}

function OptionMark({ icon: Icon }: Pick<PickerOption, "icon">) {
  if (typeof Icon === "string") {
    return (
      <span aria-hidden className="w-4 shrink-0 text-center leading-none">
        {Icon}
      </span>
    );
  }
  return <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />;
}

export interface EditorPickerProps {
  readonly editor: Editor;
  readonly query: SlashQuery;
  readonly options: readonly PickerOption[];
  readonly listLabel: string;
  readonly emptyLabel: string;
  readonly keys: RefObject<PickerKeyHandler | null>;
  /** The positioned box the picker is placed in. */
  readonly frame: RefObject<HTMLDivElement | null>;
  readonly onChoose: (id: string) => void;
  readonly onDismiss: () => void;
}

const MENU_GAP_PX = 6;

function nextIndex(current: number, step: number, count: number): number {
  return (current + step + count) % count;
}

/** A list under the caret that the editor's own keys drive while it is open. */
export function EditorPicker(props: EditorPickerProps) {
  const { editor, query, options, keys, frame, onChoose, onDismiss } = props;
  const [active, setActive] = useState(0);
  const selected = Math.min(active, Math.max(options.length - 1, 0));
  const listId = useId();
  const optionId = (index: number) => `${listId}-option-${index}`;
  const activeOption = options.length === 0 ? null : optionId(selected);

  // The editor keeps focus while the list is open, so it is the editor that names the list and
  // the option the arrow keys are on.
  useEffect(() => {
    const field = editor.view.dom;
    field.setAttribute("aria-controls", listId);
    field.setAttribute("aria-expanded", "true");
    if (activeOption === null) field.removeAttribute("aria-activedescendant");
    else field.setAttribute("aria-activedescendant", activeOption);
    return () => {
      field.removeAttribute("aria-controls");
      field.removeAttribute("aria-activedescendant");
      field.setAttribute("aria-expanded", "false");
    };
  }, [editor, listId, activeOption]);

  function handleKey(event: KeyboardEvent): boolean {
    const chosen = options[selected];
    if (event.key === "Escape") {
      onDismiss();
      return true;
    }
    if (options.length === 0) return false;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      setActive(nextIndex(selected, event.key === "ArrowDown" ? 1 : -1, options.length));
      return true;
    }
    if (event.key === "Enter" && chosen !== undefined) {
      onChoose(chosen.id);
      return true;
    }
    return false;
  }

  useLayoutEffect(() => {
    keys.current = handleKey;
    return () => {
      keys.current = null;
    };
  });

  const caret = editor.view.coordsAtPos(query.from);
  const box = frame.current?.getBoundingClientRect();
  const top = caret.bottom - (box?.top ?? 0) + MENU_GAP_PX;
  const left = caret.left - (box?.left ?? 0);

  return (
    <div
      className="absolute z-20 w-64 overflow-hidden rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-lg"
      style={{ top, left }}
    >
      {options.length === 0 ? (
        <p className="px-3 py-2 text-muted-foreground text-sm">{props.emptyLabel}</p>
      ) : (
        <div aria-label={props.listLabel} id={listId} role="listbox">
          {options.map((option, index) => {
            return (
              <div
                aria-selected={index === selected}
                id={optionId(index)}
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm",
                  index === selected && "bg-muted",
                )}
                key={option.id}
                // The editor keeps focus while the picker is open, so a pick must not blur it.
                onMouseDown={(event) => {
                  event.preventDefault();
                  onChoose(option.id);
                }}
                onMouseEnter={() => setActive(index)}
                role="option"
                tabIndex={-1}
              >
                <OptionMark icon={option.icon} />
                <span className="truncate">{option.label}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
