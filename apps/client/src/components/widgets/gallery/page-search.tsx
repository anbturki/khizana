"use client";

import { Input } from "@anbase/components";
import { PAGE_RESOURCE_KIND, PLATFORM_APP, WIDGET_KIND } from "@khizana/shared/host";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { SEARCH_QUERY_MAX_CHARS, type SearchHit } from "@/features/search/api";
import { useSearch } from "@/features/search/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { GalleryOption, GallerySection } from "./gallery-option";
import type { GalleryActions } from "./widget-gallery-dialog";

const SEARCH_DEBOUNCE_MS = 250;

function isPage(hit: SearchHit): boolean {
  return hit.ref.app === PLATFORM_APP && hit.ref.kind === PAGE_RESOURCE_KIND;
}

export interface PageSearchProps {
  readonly actions: GalleryActions;
  /** Kept in the URL with the gallery, so a search survives a refresh. */
  readonly text: string;
  readonly onText: (text: string) => void;
}

/** Finds a page to place on home through the workspace search. */
export function PageSearch({ actions, text, onText }: PageSearchProps) {
  const t = useTranslations("home.widgets");
  const fieldId = useId();
  const { workspace } = useWorkspace();
  const settled = useDebouncedValue(text.trim(), SEARCH_DEBOUNCE_MS);
  const search = useSearch(workspace.id, settled);
  const pages = (search.data?.data ?? []).filter(isPage);

  return (
    <section className="flex flex-col gap-2">
      <label
        className="px-3 font-semibold text-muted-foreground text-xs uppercase"
        htmlFor={fieldId}
      >
        {t("galleryPages")}
      </label>
      <Input
        className="mx-3 w-auto"
        id={fieldId}
        maxLength={SEARCH_QUERY_MAX_CHARS}
        onChange={(event) => onText(event.target.value)}
        placeholder={t("searchPages")}
        type="search"
        value={text}
      />
      {settled !== "" && !search.isPending && pages.length === 0 ? (
        <p className="px-3 text-muted-foreground text-sm">{t("noPagesFound")}</p>
      ) : null}
      {pages.length === 0 ? null : (
        <GallerySection title={t("pagesFound")}>
          {pages.map((hit) => {
            const source = { kind: WIDGET_KIND.page, pageId: hit.ref.id };
            return (
              <GalleryOption
                added={actions.isOnHome(source)}
                key={hit.ref.id}
                label={hit.card.title}
                onAdd={() => actions.add(source)}
                pending={actions.pending}
              />
            );
          })}
        </GallerySection>
      )}
    </section>
  );
}
