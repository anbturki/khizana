"use client";

import { Badge, DateDisplay, MetaText } from "@anbase/components";
import { useTranslations } from "next-intl";
import { PanelSection } from "@/components/layout/panel-section";
import type { WorkspaceInvitation } from "@/features/workspaces/api";
import { highestRole } from "@/features/workspaces/model";

const PENDING = "pending" satisfies WorkspaceInvitation["status"];

export function PendingInvitations({
  invitations,
}: {
  invitations: readonly WorkspaceInvitation[];
}) {
  const t = useTranslations("members");
  const pending = invitations.filter((invitation) => invitation.status === PENDING);
  if (!pending.length) return null;

  return (
    <PanelSection title={t("invitationsHeading")}>
      <ul className="divide-y divide-divider">
        {pending.map((invitation) => {
          const role = highestRole(invitation.role);
          return (
            <li className="flex flex-wrap items-center gap-3 py-3" key={invitation.id}>
              <span className="min-w-0 flex-1 truncate text-sm">{invitation.email}</span>
              {role === null ? null : <Badge variant="outline">{t(`role.${role}`)}</Badge>}
              <MetaText>
                {t("expires")} <DateDisplay date={invitation.expiresAt} />
              </MetaText>
            </li>
          );
        })}
      </ul>
    </PanelSection>
  );
}
