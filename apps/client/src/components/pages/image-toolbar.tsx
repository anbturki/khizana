"use client";

import { Input, Toggle } from "@anbase/components";
import { CONTROL_SQUARE_CLASSES } from "@anbase/ui";
import {
  IMAGE_CAPTION_ATTR,
  IMAGE_SIZE_ATTR,
  IMAGE_SIZES,
  type ImageSize,
  PAGE_LIMITS,
} from "@khizana/shared/host";
import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { type LucideIcon, Maximize2, Minimize2, Square } from "lucide-react";
import { useTranslations } from "next-intl";
import { IMAGE_NODE } from "@/features/pages/blocks/image";
import { NodeBubble } from "./node-bubble";

const TOOL_SIZE = `${CONTROL_SQUARE_CLASSES.sm} shrink-0 px-0`;
const SIZE_ICONS = { small: Minimize2, medium: Square, full: Maximize2 } as const satisfies Record<
  ImageSize,
  LucideIcon
>;
const DEFAULT_SIZE: ImageSize = "full";

function imageState(editor: Editor) {
  const attrs = editor.getAttributes(IMAGE_NODE);
  const size = IMAGE_SIZES.find((option) => option === attrs[IMAGE_SIZE_ATTR]) ?? DEFAULT_SIZE;
  const caption: unknown = attrs[IMAGE_CAPTION_ATTR];
  return { size, caption: typeof caption === "string" ? caption : "" };
}

/** Above the selected image: how wide it is drawn and the caption under it. */
export function ImageToolbar({ editor }: { editor: Editor }) {
  const t = useTranslations("pages.image");
  const { size, caption } = useEditorState({
    editor,
    selector: ({ editor: current }) => imageState(current),
  });

  function update(attrs: Record<string, string | null>) {
    editor.chain().updateAttributes(IMAGE_NODE, attrs).run();
  }

  return (
    <NodeBubble editor={editor} label={t("tools")} node={IMAGE_NODE}>
      {IMAGE_SIZES.map((option) => {
        const Icon = SIZE_ICONS[option];
        return (
          <Toggle
            aria-label={t(`sizes.${option}`)}
            className={TOOL_SIZE}
            key={option}
            onPressedChange={() => update({ [IMAGE_SIZE_ATTR]: option })}
            pressed={size === option}
            size="sm"
            title={t(`sizes.${option}`)}
          >
            <Icon aria-hidden />
          </Toggle>
        );
      })}
      <Input
        aria-label={t("caption")}
        className="w-48"
        maxLength={PAGE_LIMITS.captionChars}
        onChange={(event) => update({ [IMAGE_CAPTION_ATTR]: event.currentTarget.value || null })}
        placeholder={t("caption")}
        value={caption}
      />
    </NodeBubble>
  );
}
