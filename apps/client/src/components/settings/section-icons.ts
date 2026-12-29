import { Bell, Link, type LucideIcon, Palette, Plug, Settings2, User, Users } from "lucide-react";
import type { SettingsSection } from "@/features/settings/sections";

export const SECTION_ICONS = {
  general: Settings2,
  members: Users,
  agents: Link,
  integrations: Plug,
  profile: User,
  notifications: Bell,
  appearance: Palette,
} as const satisfies Record<SettingsSection, LucideIcon>;
