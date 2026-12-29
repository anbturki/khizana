"use client";

import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@anbase/components";
import type { Editor } from "@tiptap/core";
import { AtSign, Paperclip } from "lucide-react";
import { useTranslations } from "next-intl";
import { SLASH_ACTIONS, SLASH_ITEMS } from "@/features/pages/blocks";
import type { UploadSlashItem } from "@/features/pages/blocks/block-definition";
import type { BlockUploadState } from "./block-upload";

const UPLOAD_ITEMS = SLASH_ITEMS.filter(
  (item): item is UploadSlashItem => item.action === SLASH_ACTIONS.upload,
);
const SPACE_BEFORE = /\s$/;

export interface ToolbarInsertFileProps {
  readonly upload: BlockUploadState;
  readonly className: string;
}

/** Picks a file to upload as an image or file block, the same as `/image` and `/file`. */
export function ToolbarInsertFile({ upload, className }: ToolbarInsertFileProps) {
  const t = useTranslations("pages");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label={t("tools.insertFile")}
          className={className}
          disabled={upload.uploading}
          size="icon-sm"
          type="button"
          variant="ghost"
        >
          <Paperclip aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {UPLOAD_ITEMS.map((item) => (
          <DropdownMenuItem key={item.id} onSelect={() => upload.start(item)}>
            <item.icon aria-hidden />
            {t(`blocks.${item.id}`)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// The mention picker opens on an `@` at the start of a word, so one is typed after a space.
function startMention(editor: Editor) {
  const { $from } = editor.state.selection;
  const before = $from.parent.textBetween(0, $from.parentOffset);
  const atWordStart = before === "" || SPACE_BEFORE.test(before);
  editor
    .chain()
    .focus()
    .insertContent(atWordStart ? "@" : " @")
    .run();
}

export interface ToolbarMentionProps {
  readonly editor: Editor;
  readonly className: string;
}

/** Opens the `@` page picker at the caret. */
export function ToolbarMention({ editor, className }: ToolbarMentionProps) {
  const t = useTranslations("pages");
  return (
    <Button
      aria-label={t("tools.mention")}
      className={className}
      onClick={() => startMention(editor)}
      size="icon-sm"
      type="button"
      variant="ghost"
    >
      <AtSign aria-hidden />
    </Button>
  );
}
