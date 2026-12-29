"use client";

import { Toggle } from "@anbase/components";
import { CONTROL_SQUARE_CLASSES } from "@anbase/ui";
import { CALLOUT_TONE_ATTR, CALLOUT_TONES } from "@khizana/shared/host";
import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { useTranslations } from "next-intl";
import { CALLOUT_TONE_ICONS } from "@/features/pages/blocks/callout";
import { CALLOUT_NODE } from "@/features/pages/blocks/callout/callout-node";
import { NodeBubble } from "./node-bubble";

const TOOL_SIZE = `${CONTROL_SQUARE_CLASSES.sm} shrink-0 px-0`;

/** Above the callout the caret is in: its tone. */
export function CalloutToolbar({ editor }: { editor: Editor }) {
  const t = useTranslations("pages.blocks.callout");
  const tone = useEditorState({
    editor,
    selector: ({ editor: current }) => current.getAttributes(CALLOUT_NODE)[CALLOUT_TONE_ATTR],
  });

  return (
    <NodeBubble editor={editor} label={t("tone")} node={CALLOUT_NODE}>
      {CALLOUT_TONES.map((option) => {
        const Icon = CALLOUT_TONE_ICONS[option];
        return (
          <Toggle
            aria-label={t(option)}
            className={TOOL_SIZE}
            key={option}
            onPressedChange={() =>
              editor
                .chain()
                .focus()
                .updateAttributes(CALLOUT_NODE, { [CALLOUT_TONE_ATTR]: option })
                .run()
            }
            pressed={tone === option}
            size="sm"
            title={t(option)}
          >
            <Icon aria-hidden />
          </Toggle>
        );
      })}
    </NodeBubble>
  );
}
