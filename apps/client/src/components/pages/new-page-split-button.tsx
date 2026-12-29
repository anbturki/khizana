"use client";

import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@anbase/components";
import { ChevronDown, FolderPlus, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Space } from "@/features/pages/api";
import { useNewPage } from "@/features/pages/use-new-page";
import { OVERLAY_PARAMS } from "@/lib/overlay-url";
import { useOverlay } from "@/lib/use-overlay";
import { NewPageKindItems } from "./new-page-kind-items";

export interface NewPageSplitButtonProps {
  /** Where the main half creates a document: the space this device last wrote in. */
  readonly space: Pick<Space, "id" | "rootPageId">;
}

/** A document in one click; the chevron offers every kind, and a new space. */
export function NewPageSplitButton({ space }: NewPageSplitButtonProps) {
  const t = useTranslations("pages");
  const newPage = useNewPage(space.id);
  const newSpace = useOverlay(OVERLAY_PARAMS.newSpace);
  return (
    <div className="flex items-center gap-px">
      <Button
        className="rounded-e-none"
        disabled={newPage.isPending}
        onClick={() => newPage.create(space.rootPageId)}
        size="sm"
        type="button"
      >
        <Plus aria-hidden />
        {t("newPage")}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            aria-label={t("newPageKind")}
            className="rounded-s-none"
            disabled={newPage.isPending}
            size="icon-sm"
            type="button"
          >
            <ChevronDown aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <NewPageKindItems
            disabled={newPage.isPending}
            onChoose={(kind) => newPage.create(space.rootPageId, kind)}
          />
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => newSpace.open()}>
            <FolderPlus aria-hidden />
            {t("home.newSpace")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
