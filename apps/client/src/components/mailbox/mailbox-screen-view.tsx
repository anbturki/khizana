"use client";

import { MAILBOX_SCREEN, type MailboxScreen } from "@/features/mailbox/params";
import { AgentsScreen } from "./agents-screen";
import { InboxScreen } from "./inbox-screen";
import { SentScreen } from "./sent-screen";
import { SettingsScreen } from "./settings-screen";

/** One Mailbox screen, rendered by that screen's page inside the layout's menu. */
export function MailboxScreenView({ screen }: { screen: MailboxScreen }) {
  switch (screen) {
    case MAILBOX_SCREEN.agents:
      return <AgentsScreen />;
    case MAILBOX_SCREEN.inbox:
      return <InboxScreen />;
    case MAILBOX_SCREEN.sent:
      return <SentScreen />;
    case MAILBOX_SCREEN.settings:
      return <SettingsScreen />;
  }
}
