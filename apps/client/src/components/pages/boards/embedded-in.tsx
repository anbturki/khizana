"use client";

import { FileText } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { useEmbeddedIn } from "@/features/pages/embed-hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { pagePath } from "@/lib/routes";

/** The docs that embed this page; nothing when none does. */
export function EmbeddedIn({ pageId }: { pageId: string }) {
  const t = useTranslations("pages");
  const headingId = useId();
  const { workspace } = useWorkspace();
  const embedders = useEmbeddedIn(workspace.id, pageId);
  const items = embedders.data?.data ?? [];
  if (items.length === 0) return null;

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-1">
      <h2 className="text-muted-foreground" id={headingId}>
        {t("embed.usedIn")}
      </h2>
      <ul className="flex flex-col gap-0.5">
        {items.map((item) => (
          <li key={item.link.id}>
            <Link
              className={`flex items-center gap-2 rounded-lg px-2 py-1 hover:bg-muted ${FOCUS_RING}`}
              href={pagePath(workspace.slug, item.link.from.id)}
            >
              <FileText aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              <span className="truncate">{item.far.card?.title ?? t("untitled")}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
