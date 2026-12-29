import { headers } from "next/headers";
import type { ReactNode } from "react";
import { AppSheetShell } from "@/components/app-sheet/app-sheet-shell";

const DOCUMENT_DESTINATION = "document";

/**
 * An app's routes, shown over whichever host page is open. A visit by URL (a shared link, a
 * refresh, a new tab) is a document load and opens full view; a click from the host opens the sheet.
 */
export default async function AppSheetLayout({ children }: { children: ReactNode }) {
  const destination = (await headers()).get("sec-fetch-dest");
  return (
    <AppSheetShell initiallyExpanded={destination === DOCUMENT_DESTINATION}>
      {children}
    </AppSheetShell>
  );
}
