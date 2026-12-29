"use client";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@anbase/components";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Fragment } from "react";
import type { PageDetail } from "@/features/pages/api";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { pagePath, workspacePath } from "@/lib/routes";
import { PageKindTile } from "./page-kind-tile";

/** All spaces, then each page from the space's root down to this one. */
export function PageBreadcrumbs({ page }: { page: PageDetail }) {
  const t = useTranslations("pages");
  const { workspace } = useWorkspace();
  const titleOf = (title: string) => (title === "" ? t("untitled") : title);
  return (
    <Breadcrumb aria-label={t("breadcrumbs")}>
      <BreadcrumbList className="flex-nowrap">
        <BreadcrumbItem className="hidden md:inline-flex">
          <BreadcrumbLink asChild>
            <Link href={workspacePath(workspace.slug, "pages")}>{t("backToPages")}</Link>
          </BreadcrumbLink>
        </BreadcrumbItem>
        {page.ancestors.map((crumb) => (
          <Fragment key={crumb.id}>
            <BreadcrumbSeparator className="hidden md:block" />
            <BreadcrumbItem className="hidden md:inline-flex">
              <BreadcrumbLink asChild>
                <Link href={pagePath(workspace.slug, crumb.id)}>{titleOf(crumb.title)}</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
          </Fragment>
        ))}
        <BreadcrumbSeparator className="hidden md:block" />
        <BreadcrumbItem className="min-w-0">
          <BreadcrumbPage className="flex min-w-0 items-center gap-1.5">
            <PageKindTile kind={page.kind} />
            <span className="truncate">{titleOf(page.title)}</span>
          </BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}
