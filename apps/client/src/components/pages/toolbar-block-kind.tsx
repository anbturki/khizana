"use client";

import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@anbase/components";
import type { Editor } from "@tiptap/core";
import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { BLOCK_KINDS, type BlockKind, isBlockKind, setBlockKind } from "./toolbar-tools";

export interface ToolbarBlockKindProps {
  readonly editor: Editor;
  readonly current: BlockKind | null;
  readonly className: string;
}

/** Turns the caret's block into text or a heading. */
export function ToolbarBlockKind({ editor, current, className }: ToolbarBlockKindProps) {
  const t = useTranslations("pages");
  const label = current === null ? t("tools.blockType") : t(`blocks.${current}`);

  function choose(value: string) {
    if (!isBlockKind(value)) return;
    setBlockKind(editor.chain().focus(), value).run();
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label={t("tools.blockTypeOf", { kind: label })}
          className={`${className} min-w-28 justify-between px-2.5`}
          size="sm"
          type="button"
          variant="ghost"
        >
          {label}
          <ChevronDown aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuRadioGroup onValueChange={choose} value={current ?? ""}>
          {BLOCK_KINDS.map((kind) => (
            <DropdownMenuRadioItem key={kind} value={kind}>
              {t(`blocks.${kind}`)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
