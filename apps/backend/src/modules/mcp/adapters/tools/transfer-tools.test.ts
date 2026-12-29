import { describe, expect, test } from "bun:test";
import { createTransferHarness } from "../../../data-transfer/testing/transfer-harness";
import { createTransferTools, TRANSFER_TOOL_NAMES } from "./transfer-tools";

describe("transfer tools", () => {
  const tools = createTransferTools({ transfers: createTransferHarness().useCases });
  const named = (name: string) => tools.find((tool) => tool.descriptor.name === name);

  test("exposes an export that any member may run and an import that needs an editor", () => {
    expect(tools.map((tool) => tool.descriptor.name).sort()).toEqual(
      Object.values(TRANSFER_TOOL_NAMES).sort(),
    );
    expect(named(TRANSFER_TOOL_NAMES.export)?.minRole).toBe("viewer");
    expect(named(TRANSFER_TOOL_NAMES.import)?.minRole).toBe("editor");
    expect(named(TRANSFER_TOOL_NAMES.import)?.descriptor.annotations.destructive).toBe(false);
  });

  test("the import input needs the file format and version", () => {
    const input = named(TRANSFER_TOOL_NAMES.import)?.descriptor.input;
    const file = { format: "khizana.data", version: 1, items: [] };
    expect(input?.safeParse({ app: "practice", transfer: "items", file }).success).toBe(true);
    expect(
      input?.safeParse({ app: "practice", transfer: "items", file: { ...file, version: 2 } })
        .success,
    ).toBe(false);
  });
});
