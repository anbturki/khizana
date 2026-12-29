"use client";

import { Button } from "@anbase/components";
import { Bot, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { PanelSection } from "@/components/layout/panel-section";
import { EmptyRegion } from "@/components/states/empty-region";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import { useConnections } from "@/features/agents/hooks";
import { useMcpServerUrl } from "@/features/agents/use-mcp-server-url";
import { useInstallations } from "@/features/apps/hooks";
import { INSTALLED } from "@/features/apps/status";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { claudeConnectorLink } from "@/lib/mcp-config";
import { ClaudeIcon } from "./claude-icon";
import { ConnectionList } from "./connection-list";
import { CopyField } from "./copy-field";
import { CreateConnectionDialog } from "./create-connection-dialog";

export function AgentsPanel() {
  const t = useTranslations("agents");
  const states = useTranslations("states");
  const { workspace } = useWorkspace();
  const connections = useConnections(workspace.id);
  const installations = useInstallations(workspace.id);
  const serverUrl = useMcpServerUrl();
  const [creating, setCreating] = useState(false);

  if (connections.isPending || serverUrl === null) {
    return <LoadingRegion label={states("loading")} />;
  }
  if (connections.isError) {
    return <ErrorRegion error={connections.error} onRetry={() => connections.refetch()} />;
  }

  const installed = (installations.data?.data ?? []).filter((item) => item.status === INSTALLED);
  const apps = installed.map(({ app, name }) => ({ app, name }));
  const appNames = new Map(apps.map(({ app, name }) => [app, name]));
  const items = connections.data.items;
  const connectButton = (
    <div className="flex flex-wrap gap-2">
      <Button asChild rounded="xl" type="button" variant="outline">
        <a href={claudeConnectorLink(serverUrl)} rel="noreferrer" target="_blank">
          <ClaudeIcon className="size-4" />
          {t("addToClaude")}
        </a>
      </Button>
      <Button onClick={() => setCreating(true)} rounded="xl" type="button">
        <Plus aria-hidden />
        {t("connect")}
      </Button>
    </div>
  );

  return (
    <>
      <PanelSection
        actions={connectButton}
        description={t("description")}
        size="pane"
        title={t("heading")}
      >
        <CopyField label={t("serverUrl")} value={serverUrl} />
        {items.length ? <ConnectionList appNames={appNames} connections={items} /> : null}
      </PanelSection>
      {items.length ? null : (
        <EmptyRegion description={t("emptyDescription")} icon={Bot} title={t("emptyTitle")} />
      )}
      <CreateConnectionDialog
        apps={apps}
        onOpenChange={setCreating}
        open={creating}
        serverUrl={serverUrl}
      />
    </>
  );
}
