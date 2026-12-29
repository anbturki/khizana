"use client";

import { Button, SheetContent, SheetRoot, SheetTitle } from "@anbase/components";
import { ArrowLeft, PanelLeft, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useTreeCollapsed } from "@/features/pages/tree-collapsed";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { isOverlayOpen, OVERLAY_PARAMS } from "@/lib/overlay-url";
import { workspacePath } from "@/lib/routes";
import { useOverlay } from "@/lib/use-overlay";
import { PageTree, type PageTreeProps } from "./page-tree";

/** On phones the space's tree opens from a button, as a sheet from the start edge. */
export function PageTreeSheet({ spaceId, activeId }: PageTreeProps) {
  const t = useTranslations("pages");
  const { workspace } = useWorkspace();
  const overlay = useOverlay(OVERLAY_PARAMS.pageTree);
  const tree = useTreeCollapsed();
  const FoldIcon = tree.collapsed ? PanelLeftOpen : PanelLeftClose;
  const open = isOverlayOpen(overlay.params, OVERLAY_PARAMS.pageTree);

  return (
    <>
      <Button
        aria-expanded={!tree.collapsed}
        aria-label={tree.collapsed ? t("expandTree") : t("collapseTree")}
        className="hidden md:inline-flex"
        onClick={tree.toggle}
        size="icon-sm"
        type="button"
        variant="ghost"
      >
        <FoldIcon aria-hidden />
      </Button>
      <Button
        aria-label={t("openTree")}
        className="md:hidden"
        onClick={() => overlay.open()}
        size="icon-sm"
        type="button"
        variant="ghost"
      >
        <PanelLeft aria-hidden />
      </Button>
      <SheetRoot onOpenChange={(next) => next || overlay.close()} open={open}>
        <SheetContent className="overflow-y-auto bg-sidebar" side="left">
          <SheetTitle className="sr-only">{t("openTree")}</SheetTitle>
          <Button asChild className="justify-start self-start" size="sm" variant="ghost">
            <Link href={workspacePath(workspace.slug, "pages")}>
              <ArrowLeft aria-hidden />
              {t("backToPages")}
            </Link>
          </Button>
          <PageTree activeId={activeId} spaceId={spaceId} />
        </SheetContent>
      </SheetRoot>
    </>
  );
}
