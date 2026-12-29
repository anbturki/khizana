import type { AppDataPurger } from "../../shared/app-data-purger";
import type { LinkRepository } from "./link-repository";

/** The app's own links go; other apps' links to it stay, marked as pointing at deleted items. */
export function createLinkPurgers(links: LinkRepository): readonly AppDataPurger[] {
  return [
    {
      kind: "outgoing_links",
      purgeBatch: ({ workspaceId, app }, limit) =>
        links.deleteBatchFromApp(workspaceId, app, limit),
    },
    {
      kind: "incoming_links",
      purgeBatch: ({ workspaceId, app }, limit) =>
        links.tombstoneBatchToApp(workspaceId, app, limit),
    },
  ];
}
