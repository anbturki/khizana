"use client";

import { Button, Input, Popover, PopoverContent, PopoverTrigger, Toggle } from "@anbase/components";
import type { Editor } from "@tiptap/core";
import { Link2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { type FormEvent, useId, useState } from "react";

const LINK_MARK = "link";

function currentHref(editor: Editor): string {
  const href: unknown = editor.getAttributes(LINK_MARK).href;
  return typeof href === "string" ? href : "";
}

export interface ToolbarLinkProps {
  readonly editor: Editor;
  readonly active: boolean;
  readonly className: string;
}

/** Links the selected text to an address, or removes the link the caret is in. */
export function ToolbarLink({ editor, active, className }: ToolbarLinkProps) {
  const t = useTranslations("pages");
  const fieldId = useId();
  const [open, setOpen] = useState(false);
  const [href, setHref] = useState("");

  function onOpenChange(next: boolean) {
    if (next) setHref(currentHref(editor));
    setOpen(next);
  }

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const chain = editor.chain().focus().extendMarkRange(LINK_MARK);
    const target = href.trim();
    if (target === "") chain.unsetLink().run();
    else chain.setLink({ href: target }).run();
    setOpen(false);
  }

  function remove() {
    editor.chain().focus().extendMarkRange(LINK_MARK).unsetLink().run();
    setOpen(false);
  }

  return (
    <Popover onOpenChange={onOpenChange} open={open}>
      <PopoverTrigger asChild>
        <Toggle aria-label={t("tools.link")} className={className} pressed={active} size="sm">
          <Link2 aria-hidden />
        </Toggle>
      </PopoverTrigger>
      <PopoverContent align="start">
        <form className="flex flex-col gap-3" onSubmit={apply}>
          <label className="font-medium text-sm" htmlFor={fieldId}>
            {t("tools.linkAddress")}
          </label>
          <Input
            id={fieldId}
            onChange={(event) => setHref(event.currentTarget.value)}
            placeholder={t("tools.linkPlaceholder")}
            type="url"
            value={href}
          />
          <span className="flex justify-end gap-2">
            {active ? (
              <Button onClick={remove} size="sm" type="button" variant="ghost">
                {t("tools.removeLink")}
              </Button>
            ) : null}
            <Button size="sm" type="submit">
              {t("tools.applyLink")}
            </Button>
          </span>
        </form>
      </PopoverContent>
    </Popover>
  );
}
