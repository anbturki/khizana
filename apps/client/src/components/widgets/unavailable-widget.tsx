"use client";

import { Button } from "@anbase/components";
import { CircleSlash } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRemoveWidget } from "@/features/home/widget-hooks";
import type { HomeWidget } from "@/features/home/widgets-api";
import { useWorkspace } from "@/features/workspaces/workspace-context";

/** The source is gone or the member lost access: say so, and offer to take it off home. */
export function UnavailableWidget({ widget }: { widget: HomeWidget }) {
  const t = useTranslations("home.widgets");
  const { workspace } = useWorkspace();
  const remove = useRemoveWidget(workspace.id);
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
      <CircleSlash aria-hidden className="size-5 text-muted-foreground" />
      <p className="font-medium text-sm">{t("unavailable")}</p>
      <p className="text-muted-foreground text-xs">{t("unavailableDescription")}</p>
      <Button
        disabled={remove.isPending}
        onClick={() => remove.mutate(widget.id)}
        size="sm"
        type="button"
        variant="outline"
      >
        {t("remove")}
      </Button>
      {remove.error === null ? null : (
        <p className="text-destructive text-xs" role="alert">
          {remove.error.message}
        </p>
      )}
    </div>
  );
}
