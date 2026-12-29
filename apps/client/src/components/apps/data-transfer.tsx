"use client";

import { Button } from "@anbase/components";
import type { ManifestDataTransfer, ManifestTransfer } from "@khizana/host-sdk";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { appsApi } from "@/features/apps/api";
import { useImportData } from "@/features/apps/hooks";
import { downloadBlob } from "@/features/pages/canvas-export";
import { useWorkspace } from "@/features/workspaces/workspace-context";

const JSON_TYPE = "application/json";

export interface DataTransferProps {
  readonly app: string;
  readonly transfers: ManifestDataTransfer;
  /** The app's reads an import can change. */
  readonly invalidateKeys: readonly (readonly unknown[])[];
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** The host's data file for each kind an app declares: export to a file, import such a file. */
export function DataTransfer({ app, transfers, invalidateKeys }: DataTransferProps) {
  const ids = new Set([...transfers.exports, ...transfers.imports].map((item) => item.id));
  return (
    <div className="flex flex-col gap-1">
      {[...ids].map((id) => (
        <TransferRow
          app={app}
          exportAs={transfers.exports.find((item) => item.id === id)}
          importAs={transfers.imports.find((item) => item.id === id)}
          invalidateKeys={invalidateKeys}
          key={id}
        />
      ))}
    </div>
  );
}

interface TransferRowProps {
  readonly app: string;
  readonly exportAs: ManifestTransfer | undefined;
  readonly importAs: ManifestTransfer | undefined;
  readonly invalidateKeys: readonly (readonly unknown[])[];
}

function TransferRow({ app, exportAs, importAs, invalidateKeys }: TransferRowProps) {
  const t = useTranslations("dataTransfer");
  const { workspace } = useWorkspace();
  const importData = useImportData(workspace.id, invalidateKeys);
  const input = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState<string | null>(null);
  const label = exportAs?.label ?? importAs?.label ?? "";

  async function exportFile(transfer: ManifestTransfer) {
    const answer = await appsApi.exportData(workspace.id, app, transfer.id);
    if (answer.error !== null) {
      setNote(t("exportFailed"));
      return;
    }
    const blob = new Blob([JSON.stringify(answer.data, null, 2)], { type: JSON_TYPE });
    downloadBlob(blob, `${app}-${transfer.id}.json`);
  }

  async function importFile(transfer: ManifestTransfer, file: File) {
    const parsed = parseJson(await file.text());
    if (parsed === null) {
      setNote(t("invalid"));
      return;
    }
    importData.mutate(
      { app, transfer: transfer.id, file: parsed },
      {
        onSuccess: (result) => setNote(t("imported", { ...result })),
        onError: (error) => setNote(error.message),
      },
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2 py-1.5">
      <span className="min-w-0 flex-1 truncate text-sm">{label}</span>
      {exportAs === undefined ? null : (
        <Button onClick={() => void exportFile(exportAs)} size="sm" type="button" variant="ghost">
          {t("export")}
        </Button>
      )}
      {importAs === undefined ? null : (
        <>
          <Button
            disabled={importData.isPending}
            onClick={() => input.current?.click()}
            size="sm"
            type="button"
            variant="ghost"
          >
            {t("import")}
          </Button>
          <input
            accept={JSON_TYPE}
            aria-label={t("importLabel", { label })}
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file !== undefined) void importFile(importAs, file);
            }}
            ref={input}
            tabIndex={-1}
            type="file"
          />
        </>
      )}
      {note === null ? null : (
        <p aria-live="polite" className="w-full text-muted-foreground text-xs">
          {note}
        </p>
      )}
    </div>
  );
}
