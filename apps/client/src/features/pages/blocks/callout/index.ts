import { CALLOUT_TONE_ATTR, CALLOUT_TONES, type CalloutTone } from "@khizana/shared/host";
import {
  CircleAlert,
  CircleCheck,
  Info,
  type LucideIcon,
  MessageSquareWarning,
} from "lucide-react";
import { type BlockDefinition, SLASH_ACTIONS } from "../block-definition";
import { CALLOUT_NODE, Callout } from "./callout-node";

export const CALLOUT_TONE_ICONS = {
  info: Info,
  warning: MessageSquareWarning,
  success: CircleCheck,
  danger: CircleAlert,
} as const satisfies Record<CalloutTone, LucideIcon>;

export const calloutBlock: BlockDefinition = {
  type: CALLOUT_NODE,
  extensions: () => [Callout],
  slash: CALLOUT_TONES.map((tone) => ({
    id: `callout.${tone}`,
    action: SLASH_ACTIONS.insert,
    icon: CALLOUT_TONE_ICONS[tone],
    keywords: ["callout", "note", "tip", "alert", tone],
    insert: (chain) => chain.setNode(CALLOUT_NODE, { [CALLOUT_TONE_ATTR]: tone }),
  })),
};
