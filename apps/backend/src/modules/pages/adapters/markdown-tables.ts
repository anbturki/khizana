import {
  isHeaderRow,
  type PageTableCell,
  pageTableSchema,
  TABLE_ALIGNS,
  TABLE_NODES,
  type TableAlign,
} from "@khizana/shared/host";
import type { AlignType, PhrasingContent, RootContent, Table, TableCell, TableRow } from "mdast";
import { BLOCKS, type EditorNode, editorNodeSchema } from "./editor-json";

type ToPhrasing = (node: EditorNode) => PhrasingContent[];
type FromPhrasing = (children: readonly PhrasingContent[]) => EditorNode[];
type NewId = () => string;

// A table cell is one line of markdown, so a line break inside it is spelled as an HTML break.
export const CELL_BREAK = "<br>";
const SINGLE_SPAN = 1;

function cellPhrasing(cell: PageTableCell, phrasing: ToPhrasing): PhrasingContent[] {
  const paragraph = editorNodeSchema.safeParse(cell.content[0]);
  if (!paragraph.success) return [];
  return phrasing(paragraph.data).map((child) =>
    child.type === "break" ? { type: "html", value: CELL_BREAK } : child,
  );
}

function emptyRow(columns: number): TableRow {
  const children = Array.from(
    { length: columns },
    (): TableCell => ({ type: "tableCell", children: [] }),
  );
  return { type: "tableRow", children };
}

/** A GitHub pipe table; a table with no header row leads with an empty one, which reads back as none. */
export function tableToMdast(node: EditorNode, phrasing: ToPhrasing): RootContent[] {
  const parsed = pageTableSchema.safeParse(node);
  if (!parsed.success) return [];
  const rows = parsed.data.content;
  const [first] = rows;
  if (first === undefined) return [];
  const body = rows.map(
    (row): TableRow => ({
      type: "tableRow",
      children: row.content.map((cell) => ({
        type: "tableCell",
        children: cellPhrasing(cell, phrasing),
      })),
    }),
  );
  const lead = isHeaderRow(first) ? [] : [emptyRow(first.content.length)];
  const align = first.content.map((cell) => cell.attrs?.align ?? null);
  return [{ type: "table", align, children: [...lead, ...body] }];
}

function alignOf(value: AlignType | undefined): TableAlign | null {
  return TABLE_ALIGNS.find((align) => align === value) ?? null;
}

function isEmptyRow(row: TableRow): boolean {
  return row.children.every((cell) => cell.children.length === 0);
}

function editorCell(
  type: string,
  cell: TableCell | undefined,
  align: TableAlign | null,
  context: { readonly newId: NewId; readonly phrasing: FromPhrasing },
): EditorNode {
  const content = context.phrasing(cell?.children ?? []);
  const paragraph = { type: BLOCKS.paragraph, content, attrs: { id: context.newId() } };
  const attrs = { colspan: SINGLE_SPAN, rowspan: SINGLE_SPAN, colwidth: null, align };
  return { type, attrs, content: [paragraph] };
}

/** The editor table for a GitHub pipe table; short rows are filled and long ones cut to the header. */
export function tableToEditor(node: Table, newId: NewId, phrasing: FromPhrasing): EditorNode {
  const [header, ...rest] = node.children;
  const columns = header?.children.length ?? 0;
  const aligns = Array.from({ length: columns }, (_, index) => alignOf(node.align?.[index]));
  const headed = header !== undefined && !isEmptyRow(header);
  const rows = headed || rest.length === 0 ? node.children : rest;
  const context = { newId, phrasing };
  const content = rows.map((row, rowIndex) => {
    const type = headed && rowIndex === 0 ? TABLE_NODES.header : TABLE_NODES.cell;
    const cells = aligns.map((align, index) =>
      editorCell(type, row.children[index], align, context),
    );
    return { type: TABLE_NODES.row, content: cells };
  });
  return { type: TABLE_NODES.table, attrs: { id: newId() }, content };
}
