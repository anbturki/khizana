"use client";

import { Button } from "@anbase/components";
import type { UseQueryResult } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import type { PageTreeItem } from "@/features/pages/api";

export type TreeQuery = UseQueryResult<{ readonly data: readonly PageTreeItem[] }>;

/** A space's pages still loading, or a failed load with a retry, in place of its rows. */
export function TreeStatus({ tree }: { tree: TreeQuery }) {
  const t = useTranslations("pages.home");
  const states = useTranslations("states");
  if (tree.isPending) {
    return (
      <p className="px-10 py-2 text-muted-foreground text-sm" role="status">
        {states("loading")}
      </p>
    );
  }
  if (!tree.isError) return null;
  return (
    <div className="flex items-center gap-3 px-10 py-1 text-sm" role="alert">
      <span className="text-destructive">{t("spaceFailed")}</span>
      <Button onClick={() => tree.refetch()} size="sm" type="button" variant="ghost">
        {states("retry")}
      </Button>
    </div>
  );
}
