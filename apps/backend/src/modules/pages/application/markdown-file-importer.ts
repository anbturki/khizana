import type { PageFileImporter } from "./page-file-import";
import { invalid } from "./page-rules";

const utf8 = new TextDecoder("utf-8", { fatal: true });

function decoded(bytes: Uint8Array): string {
  try {
    return utf8.decode(bytes);
  } catch {
    throw invalid("fileId", "A markdown file must be UTF-8 text.");
  }
}

export const markdownFileImporter: PageFileImporter = {
  toItems(file) {
    return [{ path: file.name, markdown: decoded(file.bytes) }];
  },
};
