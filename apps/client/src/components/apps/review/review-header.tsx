import { DialogClose, DialogDescription, DialogTitle } from "@anbase/components";
import { cn } from "@anbase/ui";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import type { CatalogEntry } from "@/features/apps/api";
import { AppIcon } from "../app-icon";

export interface ReviewHeaderProps {
  readonly entry: CatalogEntry;
  readonly workspaceName: string;
  readonly canChange: boolean;
}

export function ReviewHeader({ entry, workspaceName, canChange }: ReviewHeaderProps) {
  const t = useTranslations("review");
  const description = canChange ? "descriptionOwner" : "descriptionMember";
  return (
    <div className="flex items-start gap-3.5">
      <DialogClose
        aria-label={t("close")}
        className={cn(
          "order-first flex shrink-0 rounded-xl bg-card p-3 md:order-last md:bg-background md:p-2.5",
          FOCUS_RING,
        )}
      >
        <X aria-hidden className="size-[18px]" />
      </DialogClose>
      <AppIcon accent={entry.accent} className="hidden md:flex" icon={entry.icon} size="header" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <DialogTitle className="font-bold text-lg md:text-[22px]">
          {t("title", { name: entry.name })}
        </DialogTitle>
        <DialogDescription className="text-muted-foreground text-sm">
          {t(description, { name: entry.name, workspace: workspaceName })}
        </DialogDescription>
      </div>
    </div>
  );
}
