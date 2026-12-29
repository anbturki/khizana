"use client";

import { Button } from "@anbase/components";
import { Check, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

export interface GalleryOptionProps {
  readonly label: string;
  readonly detail?: string;
  readonly glyph?: ReactNode;
  readonly added: boolean;
  readonly pending: boolean;
  readonly onAdd: () => void;
}

/** One thing the member can put on home, with its add button. */
export function GalleryOption({ label, detail, glyph, added, pending, onAdd }: GalleryOptionProps) {
  const t = useTranslations("home.widgets");
  return (
    <li className="flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-muted">
      {glyph}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium text-sm">{label}</span>
        {detail === undefined ? null : (
          <span className="truncate text-muted-foreground text-xs">{detail}</span>
        )}
      </span>
      <Button
        aria-label={added ? t("onHomeNamed", { name: label }) : t("addNamed", { name: label })}
        disabled={added || pending}
        onClick={onAdd}
        size="sm"
        type="button"
        variant="outline"
      >
        {added ? <Check aria-hidden /> : <Plus aria-hidden />}
        {added ? t("onHome") : t("add")}
      </Button>
    </li>
  );
}

export function GallerySection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1">
      <h3 className="px-3 font-semibold text-muted-foreground text-xs uppercase">{title}</h3>
      <ul className="flex flex-col">{children}</ul>
    </section>
  );
}
