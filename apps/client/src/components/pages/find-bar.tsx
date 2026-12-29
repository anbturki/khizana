"use client";

import { Button, Input } from "@anbase/components";
import { CONTROL_HEIGHT_CLASSES, CONTROL_SQUARE_CLASSES } from "@anbase/ui";
import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import {
  findState,
  replaceAll,
  replaceCurrent,
  setFindQuery,
  stepFind,
} from "@/features/pages/find-replace";

const TOOL_SIZE = `${CONTROL_SQUARE_CLASSES.sm} shrink-0 px-0`;
const FIELD = `${CONTROL_HEIGHT_CLASSES.sm} min-w-0 flex-1`;
const STEP_TOOLS = [
  { id: "previous", icon: ChevronUp, step: -1 },
  { id: "next", icon: ChevronDown, step: 1 },
] as const;

export interface FindBarProps {
  readonly editor: Editor;
  readonly onClose: () => void;
}

/** Find and replace over the body, floating at the top of the content while it scrolls. */
export function FindBar({ editor, onClose }: FindBarProps) {
  const t = useTranslations("pages.find");
  const field = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const { count, current } = useEditorState({
    editor,
    selector: ({ editor: now }) => {
      const found = findState(now.state);
      return { count: found.matches.length, current: found.current };
    },
  });

  useEffect(() => {
    field.current?.focus();
    return () => {
      if (!editor.isDestroyed) setFindQuery(editor, "");
    };
  }, [editor]);

  function search(next: string) {
    setQuery(next);
    setFindQuery(editor, next);
  }

  function close() {
    onClose();
    editor.commands.focus();
  }

  function onBarKey(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape") close();
  }

  function onFieldKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    stepFind(editor, event.shiftKey ? -1 : 1);
  }

  // Replacing every match disables the button that had focus; the field keeps Escape and typing reachable.
  function replaceEvery() {
    replaceAll(editor, replacement);
    field.current?.focus();
  }

  const position = count === 0 ? t("none") : t("position", { current: current + 1, count });

  return (
    <div className="sticky top-2 z-30 flex h-0 justify-end">
      <search
        aria-label={t("label")}
        className="flex w-full max-w-md flex-wrap items-center gap-1 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg"
        onKeyDown={onBarKey}
      >
        <Input
          aria-label={t("find")}
          className={FIELD}
          onChange={(event) => search(event.currentTarget.value)}
          onKeyDown={onFieldKey}
          placeholder={t("find")}
          ref={field}
          value={query}
        />
        <span
          aria-live="polite"
          className="w-16 shrink-0 text-center text-muted-foreground text-xs"
        >
          {position}
        </span>
        {STEP_TOOLS.map((tool) => (
          <Button
            aria-label={t(tool.id)}
            className={TOOL_SIZE}
            disabled={count === 0}
            key={tool.id}
            onClick={() => stepFind(editor, tool.step)}
            size="icon-sm"
            type="button"
            variant="ghost"
          >
            <tool.icon aria-hidden />
          </Button>
        ))}
        <Button
          aria-label={t("close")}
          className={TOOL_SIZE}
          onClick={close}
          size="icon-sm"
          type="button"
          variant="ghost"
        >
          <X aria-hidden />
        </Button>
        <span className="flex w-full items-center gap-1">
          <Input
            aria-label={t("replaceWith")}
            className={FIELD}
            onChange={(event) => setReplacement(event.currentTarget.value)}
            placeholder={t("replaceWith")}
            value={replacement}
          />
          <Button
            disabled={count === 0}
            onClick={() => replaceCurrent(editor, replacement)}
            size="sm"
            type="button"
            variant="ghost"
          >
            {t("replace")}
          </Button>
          <Button
            disabled={count === 0}
            onClick={replaceEvery}
            size="sm"
            type="button"
            variant="ghost"
          >
            {t("replaceAll")}
          </Button>
        </span>
      </search>
    </div>
  );
}
