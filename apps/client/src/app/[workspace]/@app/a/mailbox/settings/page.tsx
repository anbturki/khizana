import { mailboxManifest } from "@khizana/mini-app-mailbox";
import type { Metadata } from "next";
import { MailboxScreenView } from "@/components/mailbox/mailbox-screen-view";
import { MAILBOX_SCREEN } from "@/features/mailbox/params";

export const metadata: Metadata = { title: mailboxManifest.name };

export default function MailboxSettingsPage() {
  return <MailboxScreenView screen={MAILBOX_SCREEN.settings} />;
}
