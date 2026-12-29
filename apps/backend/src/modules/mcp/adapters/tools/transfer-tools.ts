import {
  DATA_TRANSFER_LIMITS,
  OPERATION_ACCESS,
  PLATFORM_APP,
  TRANSFER_FORMAT,
  TRANSFER_ID_PATTERN,
  TRANSFER_VERSION,
} from "@khizana/shared/host";
import { z } from "zod";
import type { TransferUseCases } from "../../../data-transfer/application/transfer-use-cases";
import type { McpTool } from "../../core/tool";
import { defineTool } from "./define-tool";
import { ANY_MEMBER, appIdParam } from "./tool-params";

export const TRANSFER_TOOL_NAMES = {
  export: "platform_export_data",
  import: "platform_import_data",
} as const;

const [READ, WRITE] = OPERATION_ACCESS;

export interface TransferToolDeps {
  readonly transfers: Pick<TransferUseCases, "exportData" | "importData">;
}

const transferId = z.string().regex(TRANSFER_ID_PATTERN);
const items = z.array(z.json()).max(DATA_TRANSFER_LIMITS.maxItems);

function exportTool(deps: TransferToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: TRANSFER_TOOL_NAMES.export,
      title: "Export an app's data",
      description:
        "Exports one kind of an app's data as a Khizana data file the user can keep or import " +
        `elsewhere, at most ${DATA_TRANSFER_LIMITS.maxItems} items. Use it when the user asks ` +
        "for a backup or a copy of their data.",
      access: READ,
      minRole: ANY_MEMBER,
      destructive: false,
      idempotent: true,
      input: z.object({ app: appIdParam, transfer: transferId }).strict(),
      output: z.object({
        format: z.literal(TRANSFER_FORMAT),
        version: z.literal(TRANSFER_VERSION),
        app: z.string(),
        transfer: z.string(),
        exportedAt: z.string(),
        items,
      }),
    },
    async (ctx, { app, transfer }) => {
      const file = await deps.transfers.exportData(ctx.call, app, transfer);
      return { output: { ...file, items: [...file.items] }, refs: [] };
    },
  );
}

function importTool(deps: TransferToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: TRANSFER_TOOL_NAMES.import,
      title: "Import data into an app",
      description:
        "Imports a Khizana data file into an app. Every item is checked first and one bad item " +
        "refuses the whole file; sending the same content again changes nothing and answers " +
        "replayed true. Use it when the user hands you a data file to load.",
      access: WRITE,
      destructive: false,
      idempotent: true,
      input: z
        .object({
          app: appIdParam,
          transfer: transferId,
          file: z.object({
            format: z.literal(TRANSFER_FORMAT),
            version: z.literal(TRANSFER_VERSION),
            items,
          }),
        })
        .strict(),
      output: z.object({
        created: z.number().int(),
        updated: z.number().int(),
        unchanged: z.number().int(),
        replayed: z.boolean(),
      }),
    },
    async (ctx, { app, transfer, file }) => ({
      output: await deps.transfers.importData(ctx.call, app, transfer, file),
      refs: [],
    }),
  );
}

export function createTransferTools(deps: TransferToolDeps): readonly McpTool[] {
  return [exportTool(deps), importTool(deps)];
}
