import { HEADING_LEVELS, type HeadingLevel } from "@khizana/shared/host";
import { Heading1, Heading2, Heading3, type LucideIcon } from "lucide-react";
import { type BlockDefinition, SLASH_ACTIONS } from "../block-definition";

const LEVEL_ICONS = { 1: Heading1, 2: Heading2, 3: Heading3 } as const satisfies Record<
  HeadingLevel,
  LucideIcon
>;

export const headingBlock: BlockDefinition = {
  type: "heading",
  extensions: () => [],
  slash: HEADING_LEVELS.map((level) => ({
    id: `heading${level}`,
    action: SLASH_ACTIONS.insert,
    icon: LEVEL_ICONS[level],
    keywords: ["heading", "title", `h${level}`],
    insert: (chain) => chain.setHeading({ level }),
  })),
};
