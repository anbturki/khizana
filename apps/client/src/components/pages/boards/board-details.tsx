"use client";

import { useFormatter, useNow, useTranslations } from "next-intl";
import type { BoardPageDetail } from "@/features/pages/api";
import { EmbeddedIn } from "./embedded-in";

/** Beside the stage in read mode: what the page is, when it last changed, and where it is embedded. */
export function BoardDetails({ page }: { page: BoardPageDetail }) {
  const t = useTranslations("pages");
  const format = useFormatter();
  const now = useNow();
  const facts = [
    { term: t("canvas.kind"), value: t(`kinds.${page.kind}.label`) },
    { term: t("canvas.boardCount"), value: String(page.content.boards.length) },
    { term: t("canvas.version"), value: t("versionNumber", { version: page.docVersion }) },
    { term: t("canvas.updated"), value: format.relativeTime(new Date(page.updatedAt), now) },
  ];
  return (
    <aside
      aria-label={t("canvas.details")}
      className="hidden w-56 shrink-0 flex-col gap-3 bg-card p-4 text-sm md:flex"
    >
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
        {facts.map((fact) => (
          <div className="contents" key={fact.term}>
            <dt className="text-muted-foreground">{fact.term}</dt>
            <dd>{fact.value}</dd>
          </div>
        ))}
      </dl>
      <EmbeddedIn pageId={page.id} />
    </aside>
  );
}
