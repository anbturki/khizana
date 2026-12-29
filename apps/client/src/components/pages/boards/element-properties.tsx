"use client";

import { Button, Textarea } from "@anbase/components";
import { cn } from "@anbase/ui";
import { ChevronRight, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Fragment, useId, useState } from "react";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import type {
  ElementStyleProp,
  ElementStyles,
  SelectedElement,
} from "@/features/pages/canvas-bridge";
import type { ElementPatch } from "@/features/pages/canvas-element-edits";
import { PanelSection } from "./panel-section";
import { StyleField } from "./style-field";

const STYLE_GROUPS = [
  { section: "type", props: ["font-size", "font-weight"] },
  { section: "layout", props: ["width", "height", "margin", "padding"] },
  { section: "colour", props: ["color", "background-color"] },
] as const satisfies readonly { section: string; props: readonly ElementStyleProp[] }[];

function pathUpTo(path: string, depth: number): string {
  return path
    .split("/")
    .slice(0, depth + 1)
    .join("/");
}

function TextField({ text, onCommit }: { text: string; onCommit: (text: string) => void }) {
  const t = useTranslations("pages.canvas");
  const id = useId();
  const [value, setValue] = useState(text);
  const [shown, setShown] = useState(text);
  if (text !== shown) {
    setShown(text);
    setValue(text);
  }
  return (
    <PanelSection title={t("text")}>
      <label className="sr-only" htmlFor={id}>
        {t("textContent")}
      </label>
      <Textarea
        className="min-h-16 text-[13px]"
        id={id}
        onBlur={() => {
          if (value !== text) onCommit(value);
        }}
        onChange={(event) => setValue(event.target.value)}
        value={value}
      />
    </PanelSection>
  );
}

export interface ElementPropertiesProps {
  readonly boardName: string;
  readonly element: SelectedElement;
  readonly inline: ElementStyles;
  readonly onPatch: (patch: ElementPatch) => void;
  readonly onRemove: () => void;
  /** Selects an ancestor by path; null goes back to the whole board. */
  readonly onSelectPath: (path: string | null) => void;
}

/** The selected element inside a board: where it sits, its text, type, box and colours. */
export function ElementProperties(props: ElementPropertiesProps) {
  const { element, inline, onPatch, onSelectPath } = props;
  const t = useTranslations("pages.canvas");
  const crumbClass = cn("rounded px-1 hover:bg-well hover:text-foreground", FOCUS_RING);

  return (
    <>
      <nav
        aria-label={t("elementPath")}
        className="flex flex-wrap items-center gap-1 text-muted-foreground text-xs"
      >
        <button className={crumbClass} onClick={() => onSelectPath(null)} type="button">
          {props.boardName}
        </button>
        {element.crumbs.map((crumb, depth) => {
          const last = depth === element.crumbs.length - 1;
          return (
            <Fragment key={pathUpTo(element.path, depth)}>
              <ChevronRight aria-hidden className="size-3" />
              {last ? (
                <span aria-current="true" className="px-1 font-medium text-foreground">
                  {crumb}
                </span>
              ) : (
                <button
                  className={crumbClass}
                  onClick={() => onSelectPath(pathUpTo(element.path, depth))}
                  type="button"
                >
                  {crumb}
                </button>
              )}
            </Fragment>
          );
        })}
      </nav>
      {element.text === null ? null : (
        <TextField onCommit={(text) => onPatch({ text })} text={element.text} />
      )}
      {STYLE_GROUPS.map((group) => (
        <PanelSection key={group.section} title={t(`styleGroups.${group.section}`)}>
          <div className="grid grid-cols-2 gap-2">
            {group.props.map((prop) => (
              <StyleField
                key={`${element.path}:${prop}`}
                label={t(`styles.${prop}`)}
                onCommit={(value) => onPatch({ styles: { [prop]: value } })}
                placeholder={element.computed[prop]}
                short={t(`styleShort.${prop}`)}
                value={inline[prop]}
              />
            ))}
          </div>
        </PanelSection>
      ))}
      <Button
        className="self-start"
        onClick={props.onRemove}
        size="sm"
        type="button"
        variant="outline"
      >
        <Trash2 aria-hidden />
        {t("removeElement")}
      </Button>
    </>
  );
}
