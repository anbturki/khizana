"use client";

import { FormDialog } from "@anbase/components";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import type { CreatedConnection } from "@/features/agents/api";
import { useCreateConnection } from "@/features/agents/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { type ConnectableApp, ConnectionForm } from "./connection-form";
import { ConnectionKeyReveal } from "./connection-key-reveal";

export interface CreateConnectionDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly apps: readonly ConnectableApp[];
  readonly serverUrl: string;
}

export function CreateConnectionDialog({
  open,
  onOpenChange,
  apps,
  serverUrl,
}: CreateConnectionDialogProps) {
  const t = useTranslations("agents");
  const common = useTranslations("common");
  const formId = useId();
  const { workspace } = useWorkspace();
  const create = useCreateConnection(workspace.id);
  const [created, setCreated] = useState<CreatedConnection | null>(null);
  const revealing = created !== null;

  const handleOpenChange = (next: boolean) => {
    onOpenChange(next);
    if (next) return;
    setCreated(null);
    create.reset();
  };

  return (
    <FormDialog
      cancelLabel={revealing ? t("done") : common("cancel")}
      description={revealing ? undefined : t("createDescription")}
      formId={formId}
      hideSubmit={revealing}
      onOpenChange={handleOpenChange}
      open={open}
      pending={create.isPending}
      pendingLabel={t("creating")}
      submitLabel={t("create")}
      title={t("createTitle")}
    >
      {created === null ? (
        <ConnectionForm
          apps={apps}
          error={create.error?.message ?? null}
          formId={formId}
          onSubmit={(input) => create.mutate(input, { onSuccess: setCreated })}
        />
      ) : (
        <ConnectionKeyReveal apiKey={created.key} serverUrl={serverUrl} />
      )}
    </FormDialog>
  );
}
