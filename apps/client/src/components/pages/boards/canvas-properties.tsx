"use client";

import { ToggleGroup, ToggleGroupItem } from "@anbase/components";
import { type Board, CANVAS_LIMITS } from "@khizana/shared/host";
import { useTranslations } from "next-intl";
import { boardName } from "@/features/pages/board-edits";
import { inlineStyles } from "@/features/pages/canvas-element-edits";
import { isOverlayOpen, OVERLAY_PARAMS } from "@/lib/overlay-url";
import { useOverlay } from "@/lib/use-overlay";
import { BoardProperties, type BoardPropertiesProps } from "./board-properties";
import { BoardSource } from "./board-source";
import { ElementProperties } from "./element-properties";
import { TweaksSection } from "./tweaks-section";
import type { ElementEditing } from "./use-element-editing";

export const PROPERTY_TABS = ["design", "html"] as const;
export type PropertyTab = (typeof PROPERTY_TABS)[number];
const PROPERTY_TAB = { design: "design", html: "html" } as const satisfies Record<
  PropertyTab,
  PropertyTab
>;

function isPropertyTab(value: string): value is PropertyTab {
  return PROPERTY_TABS.some((tab) => tab === value);
}

export interface CanvasPropertiesProps {
  readonly board: Board;
  readonly styles: string;
  readonly elements: ElementEditing;
  readonly boardActions: Omit<BoardPropertiesProps, "board">;
  readonly onHtmlChange: (html: string) => void;
  readonly onStylesChange: (styles: string) => void;
  readonly onTweak: (name: string, value: string) => void;
}

export const PROPERTIES_PANEL =
  "flex max-h-[45%] min-h-0 w-full shrink-0 flex-col gap-3.5 overflow-auto bg-card p-3.5 text-[13px] md:max-h-none md:w-68";

function ElementPanel({ board, elements }: Pick<CanvasPropertiesProps, "board" | "elements">) {
  const t = useTranslations("pages.canvas");
  const { element } = elements;
  if (element === null) {
    return <p className="text-muted-foreground">{t("elementHint")}</p>;
  }
  return (
    <ElementProperties
      boardName={boardName(board, t("untitledBoard"))}
      element={element}
      inline={inlineStyles(board.html, element.path)}
      onPatch={elements.patch}
      onRemove={elements.remove}
      onSelectPath={elements.selectPath}
    />
  );
}

/** The right column while editing: the selected board or element, or the board as HTML. */
export function CanvasProperties(props: CanvasPropertiesProps) {
  const { board, elements } = props;
  const t = useTranslations("pages.canvas");
  const source = useOverlay(OVERLAY_PARAMS.boardSource);
  const tab = isOverlayOpen(source.params, OVERLAY_PARAMS.boardSource)
    ? PROPERTY_TAB.html
    : PROPERTY_TAB.design;

  function showTab(next: PropertyTab) {
    if (next === PROPERTY_TAB.html) source.open();
    else source.close();
  }

  return (
    <aside aria-label={t("properties")} className={PROPERTIES_PANEL}>
      <ToggleGroup
        aria-label={t("propertyTabs")}
        className="gap-0.5 self-start rounded-xl bg-muted p-0.5"
        onValueChange={(value) => {
          if (isPropertyTab(value)) showTab(value);
        }}
        type="single"
        value={tab}
      >
        {PROPERTY_TABS.map((option) => (
          <ToggleGroupItem
            className="h-8 rounded-lg px-3 text-muted-foreground data-[state=on]:bg-card data-[state=on]:text-primary-text"
            key={option}
            value={option}
          >
            {t(`propertyTab.${option}`)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {elements.tooLong ? (
        <p className="text-destructive text-xs" role="alert">
          {t("sourceFull", { max: CANVAS_LIMITS.boardHtmlChars })}
        </p>
      ) : null}
      {tab === PROPERTY_TAB.html ? (
        <BoardSource
          board={board}
          limits={CANVAS_LIMITS}
          onHtmlChange={props.onHtmlChange}
          onStylesChange={props.onStylesChange}
          styles={props.styles}
        />
      ) : null}
      {tab === PROPERTY_TAB.design && elements.boardId === board.id ? (
        <ElementPanel board={board} elements={elements} />
      ) : null}
      {tab === PROPERTY_TAB.design && elements.boardId !== board.id ? (
        <>
          <BoardProperties board={board} {...props.boardActions} />
          <TweaksSection onTweak={props.onTweak} styles={props.styles} />
        </>
      ) : null}
    </aside>
  );
}
