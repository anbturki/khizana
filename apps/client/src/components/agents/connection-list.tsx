"use client";

import { ConfirmDialog } from "@anbase/components";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { Connection } from "@/features/agents/api";
import { useRevokeConnection } from "@/features/agents/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { ConnectionRow } from "./connection-row";

export interface ConnectionListProps {
  readonly connections: readonly Connection[];
  readonly appNames: ReadonlyMap<string, string>;
}

export function ConnectionList({ connections, appNames }: ConnectionListProps) {
  const t = useTranslations("agents");
  const common = useTranslations("common");
  const { workspace } = useWorkspace();
  const revoke = useRevokeConnection(workspace.id);
  const [revoking, setRevoking] = useState<Connection | null>(null);

  const confirmRevoke = () => {
    if (revoking === null) return;
    revoke.mutate(revoking.id, { onSuccess: () => setRevoking(null) });
  };

  return (
    <>
      <table className="w-full text-start text-sm">
        <thead className="border-divider border-b text-muted-foreground text-[13px]">
          <tr>
            <th className="py-2.5 pe-4 text-start font-normal">{t("columns.agent")}</th>
            <th className="py-2.5 pe-4 text-start font-normal">{t("columns.access")}</th>
            <th className="hidden py-2.5 pe-4 text-start font-normal sm:table-cell">
              {t("columns.connected")}
            </th>
            <th className="hidden py-2.5 pe-4 text-start font-normal md:table-cell">
              {t("columns.lastUsed")}
            </th>
            <th className="py-2.5 text-end font-normal">
              <span className="sr-only">{t("columns.actions")}</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-divider">
          {connections.map((connection) => (
            <ConnectionRow
              appNames={appNames}
              connection={connection}
              key={connection.id}
              onRevoke={() => setRevoking(connection)}
            />
          ))}
        </tbody>
      </table>
      <ConfirmDialog
        cancelLabel={common("cancel")}
        confirmLabel={t("revoke")}
        description={t("revokeDescription")}
        error={revoke.error?.message ?? null}
        onConfirm={confirmRevoke}
        onOpenChange={(open) => setRevoking(open ? revoking : null)}
        open={revoking !== null}
        pending={revoke.isPending}
        pendingLabel={t("revoking")}
        title={t("revokeTitle", { name: revoking?.name ?? "" })}
        variant="destructive"
      />
    </>
  );
}
