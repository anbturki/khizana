"use client";

import { Button } from "@anbase/components";
import { FolderPlus, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { CreateWorkspaceDialog } from "@/components/shell/create-workspace-dialog";
import { EmptyRegion } from "@/components/states/empty-region";

export function NoWorkspace() {
  const t = useTranslations("home");
  const shell = useTranslations("shell");
  const [creating, setCreating] = useState(false);
  return (
    <>
      <EmptyRegion
        action={
          <Button onClick={() => setCreating(true)} type="button">
            <Plus aria-hidden />
            {shell("newWorkspace")}
          </Button>
        }
        description={t("noWorkspaceDescription")}
        icon={FolderPlus}
        title={t("noWorkspaceTitle")}
      />
      <CreateWorkspaceDialog onOpenChange={setCreating} open={creating} />
    </>
  );
}
