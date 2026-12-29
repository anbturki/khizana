"use client";

import { AgentsPanel } from "@/components/agents/agents-panel";
import { IntegrationsPane } from "@/components/integrations/integrations-pane";
import { TelegramLinkPane } from "@/components/integrations/telegram-link-pane";
import { MembersPanel } from "@/components/members/members-panel";
import type { SettingsView } from "@/features/settings/sections";
import { AppearancePane } from "./panes/appearance-pane";
import { GeneralPane } from "./panes/general-pane";
import { NotificationsPane } from "./panes/notifications-pane";
import { ProfilePane } from "./panes/profile-pane";

export interface SettingsPaneProps {
  readonly view: SettingsView;
  readonly onSelect: (view: SettingsView) => void;
}

export function SettingsPane({ view, onSelect }: SettingsPaneProps) {
  switch (view) {
    case "general":
      return <GeneralPane />;
    case "members":
      return <MembersPanel />;
    case "agents":
      return <AgentsPanel />;
    case "integrations":
      return <IntegrationsPane onSelect={onSelect} />;
    case "telegram":
      return <TelegramLinkPane onSelect={onSelect} />;
    case "profile":
      return <ProfilePane />;
    case "notifications":
      return <NotificationsPane onSelect={onSelect} />;
    case "appearance":
      return <AppearancePane />;
  }
}
