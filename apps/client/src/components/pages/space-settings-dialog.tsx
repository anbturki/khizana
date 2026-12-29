"use client";

import {
  Alert,
  AlertDescription,
  FormDialog,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  ToggleGroup,
  ToggleGroupItem,
} from "@anbase/components";
import { cn } from "@anbase/ui";
import { isMiniAppAccent, MINI_APP_ACCENTS, PAGE_LIMITS } from "@khizana/shared/host";
import { useTranslations } from "next-intl";
import { type FormEvent, type ReactNode, useId, useState } from "react";
import { appTone } from "@/features/apps/appearance";
import type { PageTreeItem, Space } from "@/features/pages/api";
import { usePageTree, useUpdateSpace } from "@/features/pages/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { DeleteSpaceButton } from "./delete-space-button";

// A select item cannot carry an empty value, so "open on the root page" has its own token.
const ROOT_LANDING = "root";

interface FieldProps {
  readonly label: string;
  readonly htmlFor: string;
  readonly children: ReactNode;
}

function Field({ label, htmlFor, children }: FieldProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="font-medium text-sm" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
    </div>
  );
}

function pageLabel(page: PageTreeItem, untitled: string): string {
  return page.title === "" ? untitled : page.title;
}

export interface SpaceSettingsDialogProps {
  readonly space: Space;
  readonly onClose: () => void;
}

/** Name, icon, accent tone and landing page of one space. */
export function SpaceSettingsDialog({ space, onClose }: SpaceSettingsDialogProps) {
  const t = useTranslations("pages");
  const common = useTranslations("common");
  const ids = { form: useId(), name: useId(), icon: useId(), accent: useId(), landing: useId() };
  const { workspace } = useWorkspace();
  const tree = usePageTree(workspace.id, space.id);
  const update = useUpdateSpace(workspace.id, space.id);
  const [name, setName] = useState(space.name);
  const [icon, setIcon] = useState(space.icon ?? "");
  const [accent, setAccent] = useState(space.accent);
  const [landing, setLanding] = useState(space.landingPageId ?? ROOT_LANDING);
  const pages = (tree.data?.data ?? []).filter((page) => page.parentId !== null);

  function submit(event: FormEvent) {
    event.preventDefault();
    const iconOrNone = icon.trim() === "" ? null : icon;
    const landingPageId = landing === ROOT_LANDING ? null : landing;
    update.mutate({ name, icon: iconOrNone, accent, landingPageId }, { onSuccess: onClose });
  }

  function onOpenChange(open: boolean) {
    if (!open) onClose();
  }

  return (
    <FormDialog
      cancelLabel={common("cancel")}
      description={t("settingsDescription")}
      formId={ids.form}
      onOpenChange={onOpenChange}
      open
      pending={update.isPending}
      pendingLabel={t("savingSettings")}
      submitDisabled={name.trim() === ""}
      submitLabel={t("saveSettings")}
      title={t("settingsTitle", { space: space.name })}
    >
      <form className="grid gap-4" id={ids.form} onSubmit={submit}>
        <Field htmlFor={ids.name} label={t("spaceName")}>
          <Input
            id={ids.name}
            maxLength={PAGE_LIMITS.spaceNameChars}
            onChange={(event) => setName(event.target.value)}
            value={name}
          />
        </Field>
        <Field htmlFor={ids.icon} label={t("spaceIcon")}>
          <Input
            id={ids.icon}
            maxLength={PAGE_LIMITS.iconChars}
            onChange={(event) => setIcon(event.target.value)}
            placeholder={t("spaceIconPlaceholder")}
            value={icon}
          />
        </Field>
        <Field htmlFor={ids.accent} label={t("accent")}>
          <ToggleGroup
            className="flex flex-wrap justify-start gap-2"
            id={ids.accent}
            onValueChange={(value) => {
              if (isMiniAppAccent(value)) setAccent(value);
            }}
            type="single"
            value={accent}
          >
            {MINI_APP_ACCENTS.map((tone) => (
              <ToggleGroupItem aria-label={t(`accents.${tone}`)} key={tone} value={tone}>
                <span aria-hidden className={cn("size-4 rounded-full", appTone(tone))} />
                {t(`accents.${tone}`)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </Field>
        <Field htmlFor={ids.landing} label={t("landingPage")}>
          <Select onValueChange={setLanding} value={landing}>
            <SelectTrigger id={ids.landing}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ROOT_LANDING}>{t("landingRoot")}</SelectItem>
              {pages.map((page) => (
                <SelectItem key={page.id} value={page.id}>
                  {pageLabel(page, t("untitled"))}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <DeleteSpaceButton onDeleted={onClose} space={space} />
        {update.error === null ? null : (
          <Alert variant="destructive">
            <AlertDescription>{update.error.message}</AlertDescription>
          </Alert>
        )}
      </form>
    </FormDialog>
  );
}
