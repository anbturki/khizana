"use client";

import { DropdownMenuItem } from "@anbase/components";
import { PAGE_KINDS, type PageKind } from "@khizana/shared/host";
import { useTranslations } from "next-intl";
import { PageKindTile } from "./page-kind-tile";

export interface NewPageKindItemsProps {
  readonly onChoose: (kind: PageKind) => void;
  readonly disabled: boolean;
}

/** One menu item per page kind; choosing one creates that page straight away. */
export function NewPageKindItems({ onChoose, disabled }: NewPageKindItemsProps) {
  const t = useTranslations("pages");
  return PAGE_KINDS.map((kind) => (
    <DropdownMenuItem disabled={disabled} key={kind} onSelect={() => onChoose(kind)}>
      <PageKindTile kind={kind} />
      {t(`kinds.${kind}.label`)}
    </DropdownMenuItem>
  ));
}
