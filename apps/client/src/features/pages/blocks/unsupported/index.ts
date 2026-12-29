import { UNSUPPORTED_BLOCK } from "@khizana/shared/host";
import type { BlockDefinition } from "../block-definition";
import { UnsupportedBlock } from "./unsupported-node";

export const unsupportedBlock: BlockDefinition = {
  type: UNSUPPORTED_BLOCK,
  extensions: ({ unsupportedLabel }) => [UnsupportedBlock.configure({ label: unsupportedLabel })],
  slash: [],
};
