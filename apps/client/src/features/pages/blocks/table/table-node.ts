import { TABLE_NODES } from "@khizana/shared/host";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";

// A cell holds one paragraph of inline text, so every table has a markdown pipe-table form.
const CELL_CONTENT = "paragraph";

export const TABLE_NODE = TABLE_NODES.table;

/** The table, its rows, and cells narrowed to one paragraph each; Tab moves between cells. */
export const TABLE_EXTENSIONS = [
  Table,
  TableRow,
  TableHeader.extend({ content: CELL_CONTENT }),
  TableCell.extend({ content: CELL_CONTENT }),
];
