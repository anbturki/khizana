"use client";

import { PAGE_RESOURCE_KIND, PLATFORM_APP } from "@khizana/shared/host";
import { FileText, Link2 } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import type { Backlink } from "@/features/pages/api";
import { useBacklinks } from "@/features/pages/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { pagePath } from "@/lib/routes";

function isPage(backlink: Backlink): boolean {
  const { from } = backlink.link;
  return from.app === PLATFORM_APP && from.kind === PAGE_RESOURCE_KIND;
}

function BacklinkRow({ backlink }: { backlink: Backlink }) {
  const t = useTranslations("pages");
  const { workspace } = useWorkspace();
  const title = backlink.far.card?.title ?? t("untitled");
  const content = (
    <>
      <FileText aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <span className="truncate">{title}</span>
    </>
  );
  const rowClass = "flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm";
  if (!isPage(backlink)) return <li className={rowClass}>{content}</li>;
  return (
    <li>
      <Link
        className={`${rowClass} hover:bg-card/60 ${FOCUS_RING}`}
        href={pagePath(workspace.slug, backlink.link.from.id)}
      >
        {content}
      </Link>
    </li>
  );
}

/** The pages and items that mention this page, as far as the member may open them; nothing when none. */
export function BacklinksPanel({ pageId }: { pageId: string }) {
  const t = useTranslations("pages");
  const headingId = useId();
  const { workspace } = useWorkspace();
  const backlinks = useBacklinks(workspace.id, pageId);
  const items = backlinks.data?.data ?? [];
  if (items.length === 0) return null;

  return (
    <section
      aria-labelledby={headingId}
      className="mt-6 flex flex-col gap-2 rounded-2xl bg-well p-4"
    >
      <h2
        className="flex items-center gap-2 font-semibold text-muted-foreground text-sm"
        id={headingId}
      >
        <Link2 aria-hidden className="size-4" />
        {t("backlinks")}
      </h2>
      <ul className="flex flex-col gap-0.5">
        {items.map((backlink) => (
          <BacklinkRow backlink={backlink} key={backlink.link.id} />
        ))}
      </ul>
    </section>
  );
}
