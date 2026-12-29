"use client";

import { Button, Input } from "@anbase/components";
import { type Board, CANVAS_LIMITS } from "@khizana/shared/host";
import { ArrowDown, ArrowUp, Copy, type LucideIcon, PenLine, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";
import {
  BOARD_PRESET_NAMES,
  BOARD_PRESETS,
  BOARD_STEPS,
  type BoardChange,
  type BoardStep,
} from "@/features/pages/board-edits";
import { FrameField } from "./frame-field";
import { PanelSection } from "./panel-section";

const STEP_ICONS = { up: ArrowUp, down: ArrowDown } as const satisfies Record<
  BoardStep,
  LucideIcon
>;

export interface BoardPropertiesProps {
  readonly board: Board;
  readonly canStep: (step: BoardStep) => boolean;
  readonly canRemove: boolean;
  readonly canDuplicate: boolean;
  /** `typing` folds a run of keystrokes in one field into one undo step. */
  readonly onChange: (change: BoardChange, typing?: string) => void;
  readonly onStep: (step: BoardStep) => void;
  readonly onDuplicate: () => void;
  readonly onRemove: () => void;
  readonly onEditContent: () => void;
}

/** The selected board's title, frame, size presets and place among the boards. */
export function BoardProperties(props: BoardPropertiesProps) {
  const { board, canStep, onChange, onStep } = props;
  const t = useTranslations("pages.canvas");
  const titleId = useId();

  return (
    <>
      <PanelSection title={t("boardSection")}>
        <label className="sr-only" htmlFor={titleId}>
          {t("boardTitle")}
        </label>
        <Input
          id={titleId}
          maxLength={CANVAS_LIMITS.boardTitleChars}
          onChange={(event) => onChange({ title: event.target.value }, `title:${board.id}`)}
          placeholder={t("untitledBoard")}
          value={board.title}
        />
        <Button onClick={props.onEditContent} size="sm" type="button" variant="outline">
          <PenLine aria-hidden />
          {t("editContent")}
        </Button>
      </PanelSection>
      <PanelSection title={t("frame")}>
        <div className="grid grid-cols-2 gap-2">
          <FrameField
            label={t("width")}
            limits={CANVAS_LIMITS}
            onChange={(w) => onChange({ w })}
            value={board.w}
          />
          <FrameField
            label={t("height")}
            limits={CANVAS_LIMITS}
            onChange={(h) => onChange({ h })}
            value={board.h}
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {BOARD_PRESET_NAMES.map((name) => {
            const size = BOARD_PRESETS[name];
            const current = board.w === size.w && board.h === size.h;
            return (
              <Button
                aria-pressed={current}
                className="aria-pressed:bg-accent aria-pressed:text-primary-text"
                key={name}
                onClick={() => onChange(size)}
                size="sm"
                type="button"
                variant="outline"
              >
                {t(`presets.${name}`)}
              </Button>
            );
          })}
        </div>
      </PanelSection>
      <PanelSection title={t("arrange")}>
        <div className="flex flex-wrap gap-1.5">
          {BOARD_STEPS.map((step) => {
            const Icon = STEP_ICONS[step];
            return (
              <Button
                disabled={!canStep(step)}
                key={step}
                onClick={() => onStep(step)}
                size="sm"
                type="button"
                variant="outline"
              >
                <Icon aria-hidden />
                {t(`move.${step}`)}
              </Button>
            );
          })}
          <Button
            disabled={!props.canDuplicate}
            onClick={props.onDuplicate}
            size="sm"
            type="button"
            variant="outline"
          >
            <Copy aria-hidden />
            {t("duplicate")}
          </Button>
          <Button
            disabled={!props.canRemove}
            onClick={props.onRemove}
            size="sm"
            type="button"
            variant="outline"
          >
            <Trash2 aria-hidden />
            {t("removeBoard")}
          </Button>
        </div>
      </PanelSection>
    </>
  );
}
