"use client";

import { Button } from "@anbase/components";
import { LayoutDashboard, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { EmptyRegion } from "@/components/states/empty-region";
import { useAddWidgets } from "@/features/home/widget-hooks";
import { CLASSIC_HOME } from "@/features/home/widget-layout";
import { useWorkspace } from "@/features/workspaces/workspace-context";

/** A home the member emptied: nothing comes back until they choose, the classic cards included. */
export interface HomeEmptyProps {
  readonly onAddWidget: () => void;
  /** Set when the member just removed the last widget, so focus lands somewhere useful. */
  readonly autoFocusAdd: boolean;
}

export function HomeEmpty({ onAddWidget, autoFocusAdd }: HomeEmptyProps) {
  const t = useTranslations("home.widgets");
  const { workspace } = useWorkspace();
  const classic = useAddWidgets(workspace.id);
  const add = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (autoFocusAdd) add.current?.focus();
  }, [autoFocusAdd]);
  return (
    <EmptyRegion
      action={
        <div className="flex flex-wrap justify-center gap-2">
          <Button onClick={onAddWidget} ref={add} type="button">
            <Plus aria-hidden />
            {t("addWidget")}
          </Button>
          <Button
            disabled={classic.isPending}
            onClick={() => classic.mutate(CLASSIC_HOME)}
            type="button"
            variant="outline"
          >
            {t("addCurrentCards")}
          </Button>
        </div>
      }
      description={t("emptyDescription")}
      footer={
        classic.error === null ? undefined : (
          <span className="text-destructive" role="alert">
            {classic.error.message}
          </span>
        )
      }
      icon={LayoutDashboard}
      title={t("emptyTitle")}
    />
  );
}
