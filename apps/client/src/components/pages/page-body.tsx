"use client";

import { PAGE_KIND, pageEmbeds } from "@khizana/shared/host";
import type { Editor } from "@tiptap/core";
import { useRef } from "react";
import type { DocPageDetail, PageDetail } from "@/features/pages/api";
import type { PageDisplay } from "@/features/pages/display/page-display";
import { usePageDisplay } from "@/features/pages/display/use-page-display";
import { usePageTree } from "@/features/pages/hooks";
import { canEdit } from "@/features/pages/roles";
import { type Autosave, useAutosave } from "@/features/pages/use-autosave";
import { PAGE_MODE, type PageModeControl, usePageMode } from "@/features/pages/use-page-mode";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { BacklinksPanel } from "./backlinks-panel";
import { type BlockUploadState, useBlockUpload } from "./block-upload";
import { CanvasBody } from "./boards/canvas-body";
import { documentColumnClass } from "./page-display-classes";
import { PageEditor } from "./page-editor";
import { PageMeta } from "./page-meta";
import { PageNotices } from "./page-notices";
import { PageOutline } from "./page-outline";
import { PageTitle } from "./page-title";
import { PageToolbar } from "./page-toolbar";
import { PageTopBar } from "./page-top-bar";
import { type PageEditorHandle, usePageEditor } from "./use-page-editor";

export interface PageBodyProps {
  readonly page: PageDetail;
  readonly onLoadLatest: () => void;
}

interface DocBodyProps {
  readonly page: DocPageDetail;
  readonly onLoadLatest: () => void;
}

interface PageDocumentProps extends DocBodyProps {
  readonly handle: PageEditorHandle & { readonly editor: Editor };
  readonly mode: PageModeControl;
  readonly autosave: Autosave;
  readonly upload: BlockUploadState;
  readonly display: PageDisplay;
}

function PageDocument({
  page,
  onLoadLatest,
  handle,
  mode,
  autosave,
  upload,
  display,
}: PageDocumentProps) {
  const { workspace } = useWorkspace();
  const scroller = useRef<HTMLDivElement>(null);
  const tree = usePageTree(workspace.id, page.spaceId);
  const mentionTargets = (tree.data?.data ?? []).filter((item) => item.id !== page.id);
  const editing = mode.mode === PAGE_MODE.edit;
  const showDetails = display.showDetails && !editing;
  const embedHost = {
    workspaceId: workspace.id,
    hostPageId: page.id,
    docVersion: page.docVersion,
    savedBlockIds: new Set(pageEmbeds(page.doc).map((embed) => embed.attrs.id)),
    editable: editing,
  };

  return (
    <div
      className="flex min-h-0 flex-1 gap-6 overflow-auto px-3 pt-2 pb-8 md:px-6 md:pt-3"
      ref={scroller}
    >
      <article className={documentColumnClass(display)}>
        <PageNotices
          archivedAt={page.archivedAt}
          autosave={autosave}
          onLoadLatest={onLoadLatest}
          pageId={page.id}
        />
        <PageTitle editing={editing} page={page} />
        {showDetails ? (
          <PageMeta editor={handle.editor} pageId={page.id} updatedAt={page.updatedAt} />
        ) : null}
        <PageEditor
          editable={editing}
          embedHost={embedHost}
          handle={handle}
          mentionTargets={mentionTargets}
          upload={upload}
        />
        {display.showBacklinks ? <BacklinksPanel pageId={page.id} /> : null}
      </article>
      {display.showOutline ? <PageOutline editor={handle.editor} scroller={scroller} /> : null}
    </div>
  );
}

function DocBody({ page, onLoadLatest }: DocBodyProps) {
  const { workspace } = useWorkspace();
  const mayEdit = canEdit(workspace.role) && page.archivedAt === null;
  const display = usePageDisplay(page.id);
  const mode = usePageMode(mayEdit, display.display.openIn);
  const editing = mode.mode === PAGE_MODE.edit;
  const autosave = useAutosave({
    workspaceId: workspace.id,
    pageId: page.id,
    docVersion: page.docVersion,
    editing,
  });
  const handle = usePageEditor({ doc: page.doc, editable: editing, onChange: autosave.schedule });
  const upload = useBlockUpload(handle.editor, handle.fileDrops);
  const { editor } = handle;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageTopBar
        display={display}
        mayEdit={mayEdit}
        mode={mode}
        onRetrySave={autosave.retry}
        page={page}
        saveState={autosave.state}
      />
      {editing && editor !== null ? <PageToolbar editor={editor} upload={upload} /> : null}
      {editor === null ? null : (
        <PageDocument
          autosave={autosave}
          display={display.display}
          handle={{ ...handle, editor }}
          mode={mode}
          onLoadLatest={onLoadLatest}
          page={page}
          upload={upload}
        />
      )}
    </div>
  );
}

/** One loaded version of a page: read by default, edited on purpose, saved as it changes. */
export function PageBody({ page, onLoadLatest }: PageBodyProps) {
  if (page.kind === PAGE_KIND.doc) return <DocBody onLoadLatest={onLoadLatest} page={page} />;
  return <CanvasBody onLoadLatest={onLoadLatest} page={page} />;
}
