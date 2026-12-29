import { createLinkWrites } from "./link-writes";
import { createReferenceReads } from "./reference-reads";
import type { ReferenceUseCaseDeps } from "./reference-rules";

export type {
  CreatedLink,
  CreateLinkInput,
  LinkListQuery,
  ReferenceContent,
  ReferenceUseCaseDeps,
  SyncMentionsInput,
  TombstoneInput,
} from "./reference-rules";

export function createReferenceUseCases(deps: ReferenceUseCaseDeps) {
  return { ...createLinkWrites(deps), ...createReferenceReads(deps) };
}

export type ReferenceUseCases = ReturnType<typeof createReferenceUseCases>;
