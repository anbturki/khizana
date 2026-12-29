"use client";

import { Button, Popover, PopoverContent, PopoverTrigger, Toggle } from "@anbase/components";
import { cn } from "@anbase/ui";
import { TEXT_TONES, type TextTone, TONE_ATTR, TONE_MARKS } from "@khizana/shared/host";
import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { Ban, Baseline } from "lucide-react";
import { useTranslations } from "next-intl";
import { SCRIPT_TOOLS } from "./toolbar-tools";

type ToneMark = (typeof TONE_MARKS)[keyof typeof TONE_MARKS];
const TONE_ROWS: readonly ToneMark[] = [TONE_MARKS.textColor, TONE_MARKS.highlight];
const SWATCH = "size-7 rounded-md";

function textStyleState(editor: Editor) {
  const toneOf = (mark: ToneMark): unknown => editor.getAttributes(mark)[TONE_ATTR];
  return {
    scripts: SCRIPT_TOOLS.map((tool) => tool.isActive(editor)),
    textColor: toneOf(TONE_MARKS.textColor),
    highlight: toneOf(TONE_MARKS.highlight),
  };
}

function setTone(editor: Editor, mark: ToneMark, tone: TextTone | null) {
  const chain = editor.chain().focus();
  if (tone === null) chain.unsetMark(mark).run();
  else chain.setMark(mark, { [TONE_ATTR]: tone }).run();
}

export interface ToolbarTextStyleProps {
  readonly editor: Editor;
  readonly className: string;
}

/** Subscript, superscript, text colour and highlight, behind one button. */
export function ToolbarTextStyle({ editor, className }: ToolbarTextStyleProps) {
  const t = useTranslations("pages.tools");
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => textStyleState(current),
  });

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          aria-label={t("textStyle")}
          className={className}
          size="icon-sm"
          title={t("textStyle")}
          type="button"
          variant="ghost"
        >
          <Baseline aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="flex w-auto flex-col gap-2">
        <span className="flex gap-0.5">
          {SCRIPT_TOOLS.map((tool, index) => (
            <Toggle
              aria-label={t(tool.id)}
              key={tool.id}
              onPressedChange={() => tool.toggle(editor.chain().focus()).run()}
              pressed={state.scripts[index] ?? false}
              size="sm"
              title={t(tool.id)}
            >
              <tool.icon aria-hidden />
            </Toggle>
          ))}
        </span>
        {TONE_ROWS.map((mark) => (
          <fieldset className="flex flex-col gap-1" key={mark}>
            <legend className="pb-1 text-muted-foreground text-xs">{t(mark)}</legend>
            <span className="flex gap-1">
              <Button
                aria-label={t("noTone")}
                className={SWATCH}
                onClick={() => setTone(editor, mark, null)}
                size="icon-sm"
                title={t("noTone")}
                type="button"
                variant="ghost"
              >
                <Ban aria-hidden />
              </Button>
              {TEXT_TONES.map((tone) => (
                <button
                  aria-label={t(`tones.${tone}`)}
                  aria-pressed={state[mark] === tone}
                  className={cn(
                    SWATCH,
                    "tone-swatch",
                    state[mark] === tone && "tone-swatch-active",
                  )}
                  data-mark={mark}
                  data-tone={tone}
                  key={tone}
                  onClick={() => setTone(editor, mark, tone)}
                  title={t(`tones.${tone}`)}
                  type="button"
                />
              ))}
            </span>
          </fieldset>
        ))}
      </PopoverContent>
    </Popover>
  );
}
