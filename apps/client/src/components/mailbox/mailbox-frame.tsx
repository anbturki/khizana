"use client";

import type { ReactNode } from "react";
import { AppFrame } from "@/components/app-frame/app-frame";
import { MailboxApp } from "./mailbox-app";

export function MailboxFrame({ children }: { children: ReactNode }) {
  return (
    <AppFrame>
      <MailboxApp>{children}</MailboxApp>
    </AppFrame>
  );
}
