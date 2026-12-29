"use client";

import { Alert, AlertDescription } from "@anbase/components";
import { Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { PanelSection } from "@/components/layout/panel-section";
import { EmptyRegion } from "@/components/states/empty-region";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import { useWorkspaceInvitations, useWorkspaceMembers } from "@/features/workspaces/hooks";
import { canManageMembers } from "@/features/workspaces/model";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { InviteMemberDialog } from "./invite-member-dialog";
import { LeaveWorkspace } from "./leave-workspace";
import { MemberList } from "./member-list";
import { PendingInvitations } from "./pending-invitations";

export function MembersPanel() {
  const t = useTranslations("members");
  const states = useTranslations("states");
  const { workspace } = useWorkspace();
  const members = useWorkspaceMembers(workspace.id);
  const invitations = useWorkspaceInvitations(workspace.id);
  const canInvite = !workspace.personal && canManageMembers(workspace.role);

  if (members.isPending) return <LoadingRegion label={states("loading")} />;
  if (members.isError) {
    return <ErrorRegion error={members.error} onRetry={() => members.refetch()} />;
  }

  const pending = invitations.data ?? [];
  const onlyMember = members.data.data.length === 1 && !pending.length;
  const showInviteEmpty = onlyMember && canInvite;

  return (
    <>
      <PanelSection
        actions={canInvite ? <InviteMemberDialog /> : undefined}
        description={t("description")}
        size="pane"
        title={t("heading")}
      >
        {workspace.personal ? (
          <Alert>
            <AlertDescription>{t("personalNote")}</AlertDescription>
          </Alert>
        ) : null}
        <MemberList members={members.data.data} />
      </PanelSection>
      <PendingInvitations invitations={pending} />
      {showInviteEmpty ? (
        <EmptyRegion description={t("emptyDescription")} icon={Users} title={t("emptyTitle")} />
      ) : null}
      {workspace.personal ? null : <LeaveWorkspace />}
    </>
  );
}
