"use client";

import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@anbase/components";
import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ShownEmbed } from "@/features/pages/embed-api";
import type { EmbedActions } from "./embed-view";

export interface EmbedVersionMenuProps {
  readonly embed: ShownEmbed;
  readonly actions: EmbedActions;
}

/** The version chip in edit mode: pin the page as it is now, or always follow its newest version. */
export function EmbedVersionMenu({ embed, actions }: EmbedVersionMenuProps) {
  const t = useTranslations("pages.embed");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="xs" type="button" variant="ghost">
          {embed.pinned ? t("pinned", { version: embed.version }) : t("latest")}
          <ChevronDown aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => actions.pin(embed.latestVersion)}>
          {t("pinCurrent")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={actions.followLatest}>{t("alwaysLatest")}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
