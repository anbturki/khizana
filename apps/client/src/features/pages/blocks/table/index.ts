import { Table as TableIcon } from "lucide-react";
import { type BlockDefinition, SLASH_ACTIONS } from "../block-definition";
import { TABLE_EXTENSIONS, TABLE_NODE } from "./table-node";

const NEW_TABLE = { rows: 3, cols: 3, withHeaderRow: true } as const;

export const tableBlock: BlockDefinition = {
  type: TABLE_NODE,
  extensions: () => TABLE_EXTENSIONS,
  slash: [
    {
      id: "table",
      action: SLASH_ACTIONS.insert,
      icon: TableIcon,
      keywords: ["grid", "rows", "columns", "spreadsheet"],
      insert: (chain) => chain.insertTable(NEW_TABLE),
    },
  ],
};
