"use client";

import type { Editor, JSONContent } from "@tiptap/core";
import { useTranslations } from "next-intl";
import { type ChangeEvent, type RefObject, useLayoutEffect, useRef, useState } from "react";
import { SLASH_ACTIONS, SLASH_ITEMS } from "@/features/pages/blocks";
import type { UploadSlashItem } from "@/features/pages/blocks/block-definition";
import { uploadPageFile } from "@/features/pages/files";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import type { FileDropHandler } from "./use-page-editor";

const UPLOAD_ITEMS = SLASH_ITEMS.filter(
  (item): item is UploadSlashItem => item.action === SLASH_ACTIONS.upload,
);
const WILDCARD = "*";

function acceptsType(accept: string, type: string): boolean {
  return accept.split(",").some((pattern) => {
    if (!pattern.endsWith(WILDCARD)) return pattern === type;
    return type.startsWith(pattern.slice(0, -WILDCARD.length));
  });
}

/** The first upload block that takes the file: an image block for images, else a file block. */
function itemFor(file: File): UploadSlashItem | undefined {
  return UPLOAD_ITEMS.find((item) => acceptsType(item.accept, file.type));
}

export interface BlockUploadState {
  readonly input: RefObject<HTMLInputElement | null>;
  readonly uploading: boolean;
  readonly error: string | null;
  readonly start: (item: UploadSlashItem) => void;
  readonly onPicked: (event: ChangeEvent<HTMLInputElement>) => void;
}

/**
 * Stores files through the host file service, then adds the blocks showing them: a file picked
 * from an upload item, or files pasted or dropped into the body.
 */
export function useBlockUpload(
  editor: Editor | null,
  fileDrops: RefObject<FileDropHandler | null>,
): BlockUploadState {
  const { workspace } = useWorkspace();
  const input = useRef<HTMLInputElement>(null);
  const [item, setItem] = useState<UploadSlashItem | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function insertUploads(uploads: readonly [UploadSlashItem, File][], pos: number | null) {
    if (editor === null || uploads.length === 0) return;
    setUploading(true);
    setError(null);
    try {
      const nodes: JSONContent[] = [];
      for (const [upload, file] of uploads) {
        nodes.push(upload.node(await uploadPageFile(workspace.id, file)));
      }
      const chain = editor.chain().focus();
      if (pos === null) chain.insertContent(nodes).run();
      else chain.insertContentAt(pos, nodes).run();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setUploading(false);
    }
  }

  useLayoutEffect(() => {
    fileDrops.current = (files, pos) => {
      if (editor === null || !editor.isEditable) return;
      const uploads = files.flatMap((file): [UploadSlashItem, File][] => {
        const upload = itemFor(file);
        return upload === undefined ? [] : [[upload, file]];
      });
      void insertUploads(uploads, pos);
    };
    return () => {
      fileDrops.current = null;
    };
  });

  function start(next: UploadSlashItem) {
    setItem(next);
    setError(null);
    const element = input.current;
    if (element === null) return;
    element.accept = next.accept;
    element.click();
  }

  function onPicked(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (file === undefined || item === null) return;
    void insertUploads([[item, file]], null);
  }

  return { input, uploading, error, start, onPicked };
}

/** The hidden picker the upload items open, and what the upload is doing. */
export function BlockUpload({ upload }: { upload: BlockUploadState }) {
  const t = useTranslations("pages");
  return (
    <>
      <input
        aria-label={t("uploadFile")}
        className="hidden"
        onChange={upload.onPicked}
        ref={upload.input}
        type="file"
      />
      {upload.uploading ? (
        <p aria-live="polite" className="text-muted-foreground text-sm">
          {t("uploading")}
        </p>
      ) : null}
      {upload.error === null ? null : (
        <p className="text-destructive text-sm" role="alert">
          {upload.error}
        </p>
      )}
    </>
  );
}
