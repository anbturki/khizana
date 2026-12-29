"use client";

import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@anbase/components";
import { importWorkSpec } from "@khizana/mini-app-work";
import { Ellipsis } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { downloadBlob } from "@/features/pages/canvas-export";
import { workApi } from "@/features/work/api";
import { useImportWork } from "@/features/work/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";

const EXPORT_FILE = "work.json";
const JSON_TYPE = "application/json";

/** Export every area, project, milestone, view and task as one file, or import such a file. */
export function TransferMenu() {
  const t = useTranslations("work.transfer");
  const { workspace } = useWorkspace();
  const importWork = useImportWork();
  const input = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState<string | null>(null);

  async function exportAll() {
    const answer = await workApi(workspace.id).exportAll();
    const blob = new Blob([JSON.stringify(answer.data, null, 2)], { type: JSON_TYPE });
    downloadBlob(blob, EXPORT_FILE);
  }

  async function importFile(file: File) {
    const parsed = importWorkSpec.input.safeParse(JSON.parse(await file.text()));
    if (!parsed.success) {
      setNote(t("invalid"));
      return;
    }
    importWork.mutate(parsed.data, {
      onSuccess: (result) => setNote(t("imported", result)),
      onError: (error) => setNote(error.message),
    });
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button aria-label={t("menu")} size="icon" type="button" variant="ghost">
            <Ellipsis aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => void exportAll()}>{t("export")}</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => input.current?.click()}>{t("import")}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <input
        accept={JSON_TYPE}
        aria-label={t("import")}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file !== undefined) void importFile(file).catch(() => setNote(t("invalid")));
        }}
        ref={input}
        tabIndex={-1}
        type="file"
      />
      {note === null ? null : (
        <p aria-live="polite" className="w-full text-muted-foreground text-xs">
          {note}
        </p>
      )}
    </>
  );
}
