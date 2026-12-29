import type { MentionEntry } from "@khizana/host-sdk";
import { formatRef, type LinkKind, type ResourceRef } from "@khizana/shared/host";
import type { Link } from "../core/link-repository";

export interface MentionVersionChange {
  readonly link: Link;
  readonly to: ResourceRef;
}

export interface MentionPlan {
  readonly add: readonly MentionEntry[];
  readonly remove: readonly Link[];
  readonly update: readonly MentionVersionChange[];
}

function mentionKey(to: ResourceRef, kind: LinkKind): string {
  const { version: _version, ...unversioned } = to;
  return `${kind} ${formatRef(unversioned)}`;
}

/** One live mention per target and kind; the version is data on that row, not part of the key. */
export function planMentions(
  existing: readonly Link[],
  entries: readonly MentionEntry[],
): MentionPlan {
  const wanted = new Map(entries.map((entry) => [mentionKey(entry.to, entry.kind), entry]));
  const present = new Map(
    existing.map((current) => [mentionKey(current.to, current.kind), current]),
  );

  const add = [...wanted].filter(([key]) => !present.has(key)).map(([, entry]) => entry);
  const remove = existing.filter((current) => !wanted.has(mentionKey(current.to, current.kind)));
  const update: MentionVersionChange[] = [];
  for (const [key, entry] of wanted) {
    const current = present.get(key);
    if (current && current.to.version !== entry.to.version) {
      update.push({ link: current, to: entry.to });
    }
  }
  return { add, remove, update };
}
