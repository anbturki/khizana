import type { PageKindRegistry } from "../../application/page-kinds/page-kind-port";
import { canvasPageKind } from "./canvas";
import { docPageKind } from "./doc";

export const PAGE_KIND_ADAPTERS: PageKindRegistry = {
  doc: docPageKind,
  canvas: canvasPageKind,
};
