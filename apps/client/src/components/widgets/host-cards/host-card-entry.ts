import type { LucideIcon } from "lucide-react";
import type { ComponentType } from "react";

/** One built-in card: what renders on home and the glyph the gallery shows for it. */
export interface HostCardEntry {
  readonly Card: ComponentType;
  readonly icon: LucideIcon;
}
