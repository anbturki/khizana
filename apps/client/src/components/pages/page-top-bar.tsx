"use client";

import { Button } from "@anbase/components";
import { Check, History } from "lucide-react";
import { useTranslations } from "next-intl";
import type { PageDetail } from "@/features/pages/api";
import type { PageDisplayControl } from "@/features/pages/display/use-page-display";
import { SAVE_STATE, type SaveState } from "@/features/pages/use-autosave";
import { PAGE_MODE, type PageModeControl } from "@/features/pages/use-page-mode";
import { OVERLAY_PARAMS } from "@/lib/overlay-url";
import { useOverlay } from "@/lib/use-overlay";
import { PageBreadcrumbs } from "./page-breadcrumbs";
import { PageDisplayMenu } from "./page-display-menu";
import { PageModeToggle } from "./page-mode-toggle";
import { PageMoreMenu } from "./page-more-menu";
import { PageTreeSheet } from "./page-tree-sheet";
import { SaveStatus } from "./save-status";

export interface PageTopBarProps {
  readonly page: PageDetail;
  /** Whether this member may edit this page now: not a viewer, not in the trash. */
  readonly mayEdit: boolean;
  readonly mode: PageModeControl;
  readonly display: PageDisplayControl;
  readonly saveState: SaveState;
  readonly onRetrySave: () => void;
}

/** The page's path, and the switch between reading and editing with what goes with each. */
export function PageTopBar({
  page,
  mayEdit,
  mode,
  display,
  saveState,
  onRetrySave,
}: PageTopBarProps) {
  const t = useTranslations("pages");
  const history = useOverlay(OVERLAY_PARAMS.pageHistory);
  const editing = mode.mode === PAGE_MODE.edit;
  // A failed save stays in view after Done, so a lost edit is never silent.
  const showSave = editing || saveState === SAVE_STATE.failed;

  return (
    <div className="grid shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 px-2 py-1 md:px-3">
      <PageTreeSheet activeId={page.id} spaceId={page.spaceId} />
      <div className="min-w-0 overflow-hidden">
        <PageBreadcrumbs page={page} />
      </div>
      <div className="flex items-center gap-1.5">
        {showSave ? <SaveStatus onRetry={onRetrySave} state={saveState} /> : null}
        {mayEdit ? <PageModeToggle mode={mode.mode} onChange={mode.setMode} /> : null}
        {editing ? (
          <Button onClick={() => mode.setMode(PAGE_MODE.read)} size="sm" type="button">
            <Check aria-hidden />
            {t("mode.done")}
          </Button>
        ) : null}
        <PageDisplayMenu control={display} mayEdit={mayEdit} />
        <Button
          aria-label={t("history")}
          onClick={() => history.open(page.id)}
          size="icon-sm"
          type="button"
          variant="ghost"
        >
          <History aria-hidden />
        </Button>
        {mayEdit ? <PageMoreMenu page={page} /> : null}
      </div>
    </div>
  );
}
