import type { HostUseCases } from "../../host/create-host";
import type { CallContext } from "../../modules/shared/call-context";

/** The spaces an earlier version of the seed pinned; the seed no longer pins anything. */
const SEEDED_PINNED_SPACE_NAMES: readonly string[] = ["Work", "Life"];

export interface UnpinReport {
  unpinned: string[];
  alreadyUnpinned: string[];
}

/** Takes back the seed's old pins for one member, leaving every pin they made themselves. */
export async function unpinSeededSpaces(
  spaces: HostUseCases["spaces"],
  ctx: CallContext,
): Promise<UnpinReport> {
  const report: UnpinReport = { unpinned: [], alreadyUnpinned: [] };
  const pinnedIds = new Set((await spaces.listPins(ctx)).map((space) => space.id));
  const seeded = (await spaces.listSpaces(ctx)).filter((space) =>
    SEEDED_PINNED_SPACE_NAMES.includes(space.name),
  );
  for (const space of seeded) {
    if (!pinnedIds.has(space.id)) {
      report.alreadyUnpinned.push(space.name);
      continue;
    }
    await spaces.unpinSpace(ctx, space.id);
    report.unpinned.push(space.name);
  }
  return report;
}
