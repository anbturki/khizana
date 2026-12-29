import { describe, expect, test } from "bun:test";
import type { FileView } from "@khizana/host-sdk";
import { PAGE_ERROR_CODES, PAGE_KIND, PAGE_LIMITS, type PageDoc } from "@khizana/shared/host";
import { buildCallContext } from "../../shared/testing/call-context";
import { createPageHarness } from "../testing/page-harness";
import { createHostDerivedData } from "./host-derived-data";
import { createMdastPageMarkdown } from "./mdast-page-markdown";
import { PAGE_KIND_ADAPTERS } from "./page-kinds";

function imageDoc(fileIds: readonly string[]): PageDoc {
  return {
    type: "doc",
    content: fileIds.map((fileId, index) => ({
      type: "image",
      attrs: { id: `i${index}`, fileId },
    })),
  };
}

function fileView(id: string, record: FileView["record"]): FileView {
  return {
    id,
    record,
    name: id,
    mimeType: "image/png",
    byteSize: 1,
    sha256: "",
    createdAt: "2026-11-09T10:00:00.000Z",
    href: `/files/w/${id}`,
  };
}

function recordingFiles(attachedAlready: readonly string[]) {
  const looked: string[] = [];
  const attached: string[] = [];
  const files = {
    async listAppFiles() {
      return attachedAlready.map((id) => fileView(id, { kind: "page", id: "p" }));
    },
    async findAppFile(_ctx: unknown, _app: string, id: string) {
      looked.push(id);
      return fileView(id, null);
    },
    async attachFile(_ctx: unknown, _app: string, id: string) {
      attached.push(id);
      return fileView(id, { kind: "page", id: "p" });
    },
  };
  return { files, looked, attached };
}

const quiet = {
  references: {
    syncMentions: async () => ({ added: [], removed: [] }),
    tombstoneTarget: async () => 0,
  },
  search: {
    writeDocument: async () => {},
    writeSections: async () => {},
    removeDocument: async () => {},
  },
  markdown: createMdastPageMarkdown(),
  kinds: PAGE_KIND_ADAPTERS,
};

describe("page files on save", () => {
  test("files the page already holds are listed once and never looked up again", async () => {
    const recording = recordingFiles(["f1", "f2"]);
    const derived = createHostDerivedData({
      ...quiet,
      files: recording.files,
      limits: { mentionsPerSync: 200, filesPerPage: PAGE_LIMITS.filesPerPage },
    });
    const ctx = buildCallContext({ workspaceId: "w" });
    await derived.saved(ctx, {
      id: "p",
      title: "",
      kind: PAGE_KIND.doc,
      doc: imageDoc(["f1", "f2", "f3"]),
      updatedAt: new Date(),
    });
    expect(recording.looked).toEqual(["f3"]);
    expect(recording.attached).toEqual(["f3"]);
  });

  test("attaches at most the per-page cap in one save", async () => {
    const recording = recordingFiles([]);
    const derived = createHostDerivedData({
      ...quiet,
      files: recording.files,
      limits: { mentionsPerSync: 200, filesPerPage: 2 },
    });
    const ctx = buildCallContext({ workspaceId: "w" });
    await derived.saved(ctx, {
      id: "p",
      title: "",
      kind: PAGE_KIND.doc,
      doc: imageDoc(["a", "b", "c"]),
      updatedAt: new Date(),
    });
    expect(recording.attached).toEqual(["a", "b"]);
  });

  test("a body naming more files than a page may hold is refused", async () => {
    const h = createPageHarness();
    const { rootPageId } = await h.spaces.createSpace(h.ctx(), { name: "Notes" });
    const ids = Array.from({ length: PAGE_LIMITS.filesPerPage + 1 }, (_, index) => `f${index}`);
    const save = h.pages.updatePage(h.ctx(), rootPageId, { doc: imageDoc(ids), docVersion: 1 });
    await expect(save).rejects.toMatchObject({ code: PAGE_ERROR_CODES.tooManyFiles });
  });
});
