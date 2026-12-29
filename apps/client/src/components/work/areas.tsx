"use client";

import {
  Button,
  ConfirmDialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@anbase/components";
import { Ellipsis } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { Area } from "@/features/work/api";
import { useCreateArea, useDeleteArea, useUpdateArea } from "@/features/work/hooks";
import { InlineName } from "./inline-name";

export function AreaHeading({ area }: { area: Area }) {
  const t = useTranslations("work.areas");
  const common = useTranslations("work.common");
  const rename = useUpdateArea();
  const remove = useDeleteArea();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  if (editing) {
    return (
      <InlineName
        initial={area.name}
        label={t("name")}
        onCancel={() => setEditing(false)}
        onSubmit={(name) =>
          rename.mutate({ area: area.id, name }, { onSuccess: () => setEditing(false) })
        }
        pending={rename.isPending}
        submitLabel={common("save")}
      />
    );
  }
  return (
    <div className="flex items-center justify-between gap-2 px-1">
      <h3 className="truncate font-medium text-muted-foreground text-xs">{area.name}</h3>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            aria-label={t("menu", { name: area.name })}
            size="icon"
            type="button"
            variant="ghost"
          >
            <Ellipsis aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setEditing(true)}>{t("rename")}</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setConfirming(true)}>{t("delete")}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        cancelLabel={common("cancel")}
        confirmLabel={t("delete")}
        description={t("deleteText")}
        error={remove.error?.message ?? null}
        onConfirm={() => remove.mutate(area.id, { onSuccess: () => setConfirming(false) })}
        onOpenChange={setConfirming}
        open={confirming}
        pending={remove.isPending}
        title={t("deleteTitle", { name: area.name })}
        variant="destructive"
      />
    </div>
  );
}

export function NewAreaForm() {
  const t = useTranslations("work.areas");
  const create = useCreateArea();
  return (
    <div className="flex flex-col gap-1 pt-2">
      <InlineName
        label={t("new")}
        onSubmit={(name) => create.mutate(name)}
        pending={create.isPending}
        submitLabel={t("add")}
      />
      {create.isError ? <p className="text-destructive text-xs">{create.error.message}</p> : null}
    </div>
  );
}
