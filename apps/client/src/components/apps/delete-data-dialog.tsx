"use client";

import {
  Alert,
  AlertDescription,
  Button,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogRoot,
  DialogTitle,
  Input,
} from "@anbase/components";
import { MINI_APP_PURGE_GRACE_DAYS } from "@khizana/shared/host";
import { useTranslations } from "next-intl";
import { type FormEvent, useId, useState } from "react";
import { InfoTip } from "@/components/layout/info-tip";
import type { Installation } from "@/features/apps/api";
import { useDeleteAppData } from "@/features/apps/hooks";
import { isInstalled } from "@/features/apps/status";
import { useWorkspace } from "@/features/workspaces/workspace-context";

export interface DeleteDataDialogProps {
  readonly installation: Installation;
  readonly onClose: () => void;
}

/** Asks the owner to type the app's name before its data is queued for deletion. */
export function DeleteDataDialog({ installation, onClose }: DeleteDataDialogProps) {
  const t = useTranslations("apps.deleteData");
  const common = useTranslations("common");
  const { workspace } = useWorkspace();
  const remove = useDeleteAppData(workspace.id);
  const [typed, setTyped] = useState("");
  const inputId = useId();
  const { name, app } = installation;
  const uninstallFirst = isInstalled(installation);
  const confirmed = typed.trim() === name;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!confirmed) return;
    remove.mutate({ app, uninstallFirst }, { onSuccess: onClose });
  }

  function onOpenChange(open: boolean) {
    if (!open && !remove.isPending) onClose();
  }

  const title = uninstallFirst ? t("titleInstalled", { name }) : t("title", { name });
  return (
    <DialogRoot onOpenChange={onOpenChange} open>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {t("description", { name, days: MINI_APP_PURGE_GRACE_DAYS })}
          </DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={submit}>
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-1">
              <label className="font-medium text-sm" htmlFor={inputId}>
                {t("typeToConfirm", { name })}
              </label>
              <InfoTip label={t("aboutLabel")}>{t("about", { name })}</InfoTip>
            </div>
            <Input
              autoComplete="off"
              id={inputId}
              onChange={(event) => setTyped(event.target.value)}
              value={typed}
            />
          </div>
          {remove.error === null ? null : (
            <Alert variant="destructive">
              <AlertDescription>{remove.error.message}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button disabled={remove.isPending} onClick={onClose} type="button" variant="ghost">
              {common("cancel")}
            </Button>
            <Button disabled={!confirmed || remove.isPending} type="submit" variant="destructive">
              {remove.isPending ? t("deleting") : t("confirm")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </DialogRoot>
  );
}
