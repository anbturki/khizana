import { z } from "zod";
import { nodeText } from "./page-content";
import { pageDocWithEmbedsSchema } from "./page-embeds";
import { formattingProblems } from "./page-formatting";
import { BLOCK_ID_PATTERN, PAGE_LIMITS, type PageDoc } from "./pages";

/** The editor's node names for a table and its parts; a header row is a row of header cells. */
export const TABLE_NODES = {
  table: "table",
  row: "tableRow",
  header: "tableHeader",
  cell: "tableCell",
} as const;
const CELL_TYPES = [TABLE_NODES.header, TABLE_NODES.cell] as const;
const CELL_PARAGRAPH = "paragraph";

/** How a column's text lines up, the same three GitHub table syntax can spell. */
export const TABLE_ALIGNS = ["left", "center", "right"] as const;
export type TableAlign = (typeof TABLE_ALIGNS)[number];

// A cell spans exactly one row and one column, so every table has a plain markdown form.
const SINGLE_SPAN = 1;

const cellAttrsSchema = z
  .object({
    colspan: z.literal(SINGLE_SPAN).optional(),
    rowspan: z.literal(SINGLE_SPAN).optional(),
    colwidth: z.array(z.number().int().nonnegative()).nullish(),
    align: z.enum(TABLE_ALIGNS).nullish(),
  })
  .strict();

const cellParagraphSchema = z.looseObject({
  type: z.literal(CELL_PARAGRAPH),
  content: z.array(z.unknown()).optional(),
});

const cellSchema = z.object({
  type: z.enum(CELL_TYPES),
  attrs: cellAttrsSchema.optional(),
  content: z.tuple([cellParagraphSchema]),
});

const rowSchema = z.object({
  type: z.literal(TABLE_NODES.row),
  content: z.array(cellSchema).min(1),
});

export const pageTableSchema = z.object({
  type: z.literal(TABLE_NODES.table),
  attrs: z.object({ id: z.string().regex(BLOCK_ID_PATTERN) }).strict(),
  content: z.array(rowSchema).min(1),
});
export type PageTable = z.infer<typeof pageTableSchema>;
export type PageTableRow = PageTable["content"][number];
export type PageTableCell = PageTableRow["content"][number];

function isHeaderCell(cell: PageTableCell): boolean {
  return cell.type === TABLE_NODES.header;
}

export function isHeaderRow(row: PageTableRow): boolean {
  return row.content.every(isHeaderCell);
}

function shapeProblems(table: PageTable): string[] {
  const { tableRows, tableColumns, tableCellChars } = PAGE_LIMITS;
  const [first, ...rest] = table.content;
  const columns = first?.content.length ?? 0;
  const problems: string[] = [];
  if (table.content.length > tableRows) problems.push(`A table holds at most ${tableRows} rows.`);
  if (columns > tableColumns) problems.push(`A table holds at most ${tableColumns} columns.`);
  if (table.content.some((row) => row.content.length !== columns)) {
    problems.push("Every row of a table has the same number of cells.");
  }
  const firstHeaders = first?.content.filter(isHeaderCell).length ?? 0;
  const partialHeader = firstHeaders > 0 && firstHeaders < columns;
  const headerBelow = rest.some((row) => row.content.some(isHeaderCell));
  if (partialHeader || headerBelow) {
    problems.push("Only the whole first row of a table may be a header row.");
  }
  const cells = table.content.flatMap((row) => row.content);
  if (cells.some((cell) => nodeText(cell).length > tableCellChars)) {
    problems.push(`A table cell holds at most ${tableCellChars} characters.`);
  }
  return problems;
}

/**
 * A doc body with every write-time check: embeds and tables each well formed and bounded, and
 * tones, sizes, captions and dates from their closed sets.
 */
export const pageDocWriteSchema = pageDocWithEmbedsSchema.superRefine((doc: PageDoc, ctx) => {
  for (const message of formattingProblems(doc)) {
    ctx.addIssue({ code: "custom", path: ["content"], message });
  }
  doc.content.forEach((block, index) => {
    if (block.type !== TABLE_NODES.table) return;
    const parsed = pageTableSchema.safeParse(block);
    const issues = parsed.success
      ? shapeProblems(parsed.data).map((message) => ({ path: [], message }))
      : parsed.error.issues;
    for (const issue of issues) {
      ctx.addIssue({
        code: "custom",
        path: ["content", index, ...issue.path],
        message: issue.message,
      });
    }
  });
});
