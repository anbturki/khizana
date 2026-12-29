"use client";

import { Button } from "@anbase/components";
import { FolderPlus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import type { RefObject } from "react";
import { FilterField } from "@/components/layout/filter-field";
import { SegmentedToggle } from "@/components/layout/segmented-toggle";
import type { Space } from "@/features/pages/api";
import { type HomeFilter, KIND_FILTERS } from "@/features/pages/home-rows";
import { canEdit } from "@/features/pages/roles";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { OVERLAY_PARAMS } from "@/lib/overlay-url";
import { useOverlay } from "@/lib/use-overlay";
import { NewPageSplitButton } from "./new-page-split-button";

const SLASH = "/";

export interface PagesHomeHeaderProps {
  readonly count: number | null;
  readonly filter: HomeFilter;
  readonly onFilter: (next: HomeFilter) => void;
  readonly filterRef: RefObject<HTMLInputElement | null>;
  /** Where "New page" lands; null while there is no space to write in. */
  readonly newPageSpace: Space | null;
  /** Until the spaces load, it is not yet known whether "New page" or "New space" fits. */
  readonly spacesLoaded: boolean;
}

function CreateButton({ space }: { space: Space | null }) {
  const t = useTranslations("pages");
  const newSpace = useOverlay(OVERLAY_PARAMS.newSpace);
  if (space !== null) return <NewPageSplitButton space={space} />;
  return (
    <Button onClick={() => newSpace.open()} size="sm" type="button">
      <FolderPlus aria-hidden />
      {t("home.newSpace")}
    </Button>
  );
}

/** Title and count, the filter, the kind toggle, trash and "New page", on one row. */
export function PagesHomeHeader(props: PagesHomeHeaderProps) {
  const { count, filter, onFilter, newPageSpace } = props;
  const t = useTranslations("pages");
  const { workspace } = useWorkspace();
  const trash = useOverlay(OVERLAY_PARAMS.trash);
  const showCreate = props.spacesLoaded && canEdit(workspace.role);

  return (
    <header className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
      <h1 className="font-bold text-xl">{t("title")}</h1>
      {count === null ? null : <span className="text-muted-foreground text-sm">{count}</span>}
      <span className="flex-1" />
      <div className="order-last flex w-full flex-col gap-2.5 md:order-none md:w-auto md:flex-row md:items-center md:gap-3">
        <FilterField
          inputRef={props.filterRef}
          label={t("home.filter")}
          onChange={(text) => onFilter({ ...filter, text })}
          shortcut={SLASH}
          value={filter.text}
        />
        <SegmentedToggle
          label={t("home.kind")}
          labelOf={(kind) => t(`home.kinds.${kind}`)}
          onChange={(kind) => onFilter({ ...filter, kind })}
          options={KIND_FILTERS}
          value={filter.kind}
        />
      </div>
      <Button
        aria-label={t("trashTitle")}
        onClick={() => trash.open()}
        size="icon-sm"
        type="button"
        variant="ghost"
      >
        <Trash2 aria-hidden />
      </Button>
      {showCreate ? <CreateButton space={newPageSpace} /> : null}
    </header>
  );
}
