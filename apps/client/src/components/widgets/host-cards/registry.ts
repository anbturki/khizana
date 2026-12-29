import type { HostCard } from "@khizana/shared/host";
import { appLauncherCard } from "./app-launcher";
import { connectedAgentsCard } from "./connected-agents";
import { greetingCard } from "./greeting";
import type { HostCardEntry } from "./host-card-entry";
import { notificationsCard } from "./notifications";
import { recentActivityCard } from "./recent-activity";
import { remindersDueCard } from "./reminders-due";
import { searchCard } from "./search";
import { spacesCard } from "./spaces";

/** Every built-in card; a new one is a new directory plus one entry here and in HOST_CARDS. */
export const HOST_CARD_REGISTRY = {
  greeting: greetingCard,
  search: searchCard,
  recent_activity: recentActivityCard,
  connected_agents: connectedAgentsCard,
  notifications: notificationsCard,
  reminders_due: remindersDueCard,
  app_launcher: appLauncherCard,
  spaces: spacesCard,
} as const satisfies Record<HostCard, HostCardEntry>;
