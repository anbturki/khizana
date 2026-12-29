import { MailboxLayout } from "@/components/mailbox/mailbox-layout";

export default async function MailboxAppLayout({
  params,
  children,
}: LayoutProps<"/[workspace]/a/mailbox">) {
  const { workspace } = await params;
  return <MailboxLayout slug={workspace}>{children}</MailboxLayout>;
}
