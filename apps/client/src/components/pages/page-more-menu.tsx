"use client";

import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@anbase/components";
import { Ellipsis } from "lucide-react";
import { useTranslations } from "next-intl";
import type { PageDetail } from "@/features/pages/api";
import { useNewPage } from "@/features/pages/use-new-page";
import { NewPageKindItems } from "./new-page-kind-items";

/** Page actions that change the space; only offered to a member who may edit. */
export function PageMoreMenu({ page }: { page: PageDetail }) {
  const t = useTranslations("pages");
  const newPage = useNewPage(page.spaceId);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button aria-label={t("moreActions")} size="icon-sm" type="button" variant="ghost">
          <Ellipsis aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t("addSubpage")}</DropdownMenuLabel>
          <NewPageKindItems
            disabled={newPage.isPending}
            onChoose={(kind) => newPage.create(page.id, kind)}
          />
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
