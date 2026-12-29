"use client";

import { useParams } from "next/navigation";
import type { ReactNode } from "react";
import { pageIdSchema } from "@/features/pages/page-id";
import { PageScreen } from "./page-screen";
import { PagesHome } from "./pages-home";

/**
 * Lives in the Pages layout, which stays mounted while the page id changes, so moving between
 * pages keeps the tree, the card and the last page on screen. The route files only validate.
 */
export function PagesShell({ children }: { children: ReactNode }) {
  const { pageId } = useParams<{ pageId?: string }>();
  if (pageId === undefined) return <PagesHome />;
  if (!pageIdSchema.safeParse(pageId).success) return children;
  return (
    <>
      <PageScreen pageId={pageId} />
      {children}
    </>
  );
}
