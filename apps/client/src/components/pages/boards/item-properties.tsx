"use client";

import { Button, Input } from "@anbase/components";
import { cn } from "@anbase/ui";
import {
  type Board,
  CANVAS_LIMITS,
  type CanvasLink,
  type CanvasNote,
  NOTE_COLORS,
} from "@khizana/shared/host";
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  type LucideIcon,
  Trash2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { boardName } from "@/features/pages/board-edits";
import {
  ALIGNMENTS,
  type Alignment,
  DISTRIBUTIONS,
  type Distribution,
} from "@/features/pages/canvas-snap";
import { NOTE_SWATCHES } from "@/features/pages/note-colors";
import { PanelSection } from "./panel-section";
import type { ItemCommands } from "./use-item-commands";

const ALIGN_ICONS = {
  left: AlignStartVertical,
  centre: AlignCenterVertical,
  right: AlignEndVertical,
  top: AlignStartHorizontal,
  middle: AlignCenterHorizontal,
  bottom: AlignEndHorizontal,
} as const satisfies Record<Alignment, LucideIcon>;
const DISTRIBUTE_ICONS = {
  horizontal: AlignHorizontalSpaceAround,
  vertical: AlignVerticalSpaceAround,
} as const satisfies Record<Distribution, LucideIcon>;
/** Equal gaps need a middle item to move. */
const DISTRIBUTE_MIN = 3;

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button className="self-start" onClick={onClick} size="sm" type="button" variant="outline">
      <Trash2 aria-hidden />
      {label}
    </Button>
  );
}

export function NoteProperties({ note, items }: { note: CanvasNote; items: ItemCommands }) {
  const t = useTranslations("pages.canvas");
  return (
    <>
      <PanelSection title={t("note")}>
        <p className="text-muted-foreground text-xs">{t("noteHint")}</p>
        <fieldset className="flex gap-1.5">
          <legend className="sr-only">{t("noteColour")}</legend>
          {NOTE_COLORS.map((color) => (
            <button
              aria-pressed={note.color === color}
              aria-label={t(`noteColours.${color}`)}
              className={cn(
                "size-7 rounded-full aria-pressed:outline-2 aria-pressed:outline-primary aria-pressed:outline-offset-2",
                FOCUS_RING,
              )}
              key={color}
              onClick={() => items.colourNote(note.id, color)}
              style={{ backgroundColor: NOTE_SWATCHES[color].paper }}
              type="button"
            />
          ))}
        </fieldset>
      </PanelSection>
      <RemoveButton label={t("removeNote")} onClick={() => items.removeItems([note.id])} />
    </>
  );
}

export interface LinkPropertiesProps {
  readonly link: CanvasLink;
  readonly boards: readonly Board[];
  readonly items: ItemCommands;
}

export function LinkProperties({ link, boards, items }: LinkPropertiesProps) {
  const t = useTranslations("pages.canvas");
  const id = useId();
  const nameOf = (boardId: string) => {
    const board = boards.find((each) => each.id === boardId);
    return board === undefined ? "" : boardName(board, t("untitledBoard"));
  };
  return (
    <>
      <PanelSection title={t("link")}>
        <p className="text-muted-foreground text-xs">
          {t("linkEnds", { from: nameOf(link.from), to: nameOf(link.to) })}
        </p>
        <label className="sr-only" htmlFor={id}>
          {t("linkLabel")}
        </label>
        <Input
          id={id}
          maxLength={CANVAS_LIMITS.linkLabelChars}
          onChange={(event) => items.labelLink(link.id, event.target.value)}
          placeholder={t("linkLabel")}
          value={link.label}
        />
      </PanelSection>
      <RemoveButton label={t("removeLink")} onClick={() => items.removeItems([link.id])} />
    </>
  );
}

export function GroupProperties({ ids, items }: { ids: readonly string[]; items: ItemCommands }) {
  const t = useTranslations("pages.canvas");
  return (
    <PanelSection title={t("selectedCount", { count: ids.length })}>
      <div className="grid grid-cols-6 gap-1">
        {ALIGNMENTS.map((alignment) => {
          const Icon = ALIGN_ICONS[alignment];
          return (
            <Button
              aria-label={t(`align.${alignment}`)}
              key={alignment}
              onClick={() => items.align(ids, alignment)}
              size="icon-sm"
              title={t(`align.${alignment}`)}
              type="button"
              variant="ghost"
            >
              <Icon aria-hidden />
            </Button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {DISTRIBUTIONS.map((direction) => {
          const Icon = DISTRIBUTE_ICONS[direction];
          return (
            <Button
              disabled={ids.length < DISTRIBUTE_MIN}
              key={direction}
              onClick={() => items.distribute(ids, direction)}
              size="sm"
              type="button"
              variant="outline"
            >
              <Icon aria-hidden />
              {t(`distribute.${direction}`)}
            </Button>
          );
        })}
      </div>
    </PanelSection>
  );
}
