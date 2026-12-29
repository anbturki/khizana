import { OPERATION_ACCESS, PLATFORM_APP } from "@khizana/shared/host";
import { z } from "zod";
import {
  type HostedTransfer,
  TRANSFER_KINDS,
} from "../../data-transfer/application/transfer-use-cases";
import {
  markdownImportSchema,
  PAGES_MARKDOWN_TRANSFER,
  type PageTransfer,
} from "../application/page-transfer";

const [READ, WRITE] = OPERATION_ACCESS;

/** Pages as one export and one import of the host's data-transfer files. */
export function pageHostedTransfers(transfer: PageTransfer): readonly HostedTransfer[] {
  return [
    {
      app: PLATFORM_APP,
      kind: TRANSFER_KINDS.exports,
      id: PAGES_MARKDOWN_TRANSFER,
      access: READ,
      input: z.object({}),
      run: (ctx) => transfer.exportMarkdown(ctx),
    },
    {
      app: PLATFORM_APP,
      kind: TRANSFER_KINDS.imports,
      id: PAGES_MARKDOWN_TRANSFER,
      access: WRITE,
      input: markdownImportSchema,
      run: (ctx, input) => transfer.importMarkdown(ctx, markdownImportSchema.parse(input)),
    },
  ];
}
