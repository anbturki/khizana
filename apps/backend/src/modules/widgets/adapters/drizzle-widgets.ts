import { type HostDbExecutor, homeLayout, homeWidget } from "@khizana/db/host";
import { member } from "@khizana/db/schemas";
import { WIDGET_KINDS, WIDGET_SIZES } from "@khizana/shared/host";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { MemberHomes } from "../../workspaces/core/member-homes";
import type { StoredWidget, WidgetRepository } from "../application/widget-store";

function memberLayout(workspaceId: string, memberId: string) {
  return and(eq(homeWidget.workspaceId, workspaceId), eq(homeWidget.memberId, memberId));
}

function layoutMark(workspaceId: string, memberId: string) {
  return and(eq(homeLayout.workspaceId, workspaceId), eq(homeLayout.memberId, memberId));
}

function oneOf<T extends string>(values: readonly T[], value: string, column: string): T {
  const match = values.find((candidate) => candidate === value);
  if (match === undefined) throw new Error(`home_widget row holds an unknown ${column}: ${value}`);
  return match;
}

function toWidget(row: typeof homeWidget.$inferSelect): StoredWidget {
  return {
    ...row,
    kind: oneOf(WIDGET_KINDS, row.kind, "kind"),
    size: oneOf(WIDGET_SIZES, row.size, "size"),
  };
}

export function createDrizzleWidgets(exec: HostDbExecutor): WidgetRepository {
  return {
    // The member's own membership row is the one row every change to their home shares, so
    // locking it serialises them even while the home is empty and there is no widget row yet.
    async lockLayout(workspaceId, memberId) {
      await exec
        .select({ id: member.id })
        .from(member)
        .where(and(eq(member.organizationId, workspaceId), eq(member.userId, memberId)))
        .for("update");
    },

    async isInitialized(workspaceId, memberId) {
      const rows = await exec
        .select({ memberId: homeLayout.memberId })
        .from(homeLayout)
        .where(layoutMark(workspaceId, memberId))
        .limit(1);
      return rows.length > 0;
    },

    async markInitialized(workspaceId, memberId, at) {
      await exec.insert(homeLayout).values({ workspaceId, memberId, initializedAt: at });
    },

    async listLayout(workspaceId, memberId) {
      const rows = await exec
        .select()
        .from(homeWidget)
        .where(memberLayout(workspaceId, memberId))
        .orderBy(asc(homeWidget.position), asc(homeWidget.id));
      return rows.map(toWidget);
    },

    async insertWidgets(widgets) {
      if (widgets.length === 0) return;
      await exec.insert(homeWidget).values([...widgets]);
    },

    async setSize(workspaceId, memberId, id, size) {
      await exec
        .update(homeWidget)
        .set({ size })
        .where(and(memberLayout(workspaceId, memberId), eq(homeWidget.id, id)));
    },

    // One statement for the whole renumbering (postgresql.org/docs/current/sql-update.html,
    // UPDATE ... FROM), so a reorder is one round trip however many widgets move.
    async place(workspaceId, memberId, placements) {
      if (placements.length === 0) return;
      const values = sql.join(
        placements.map(({ id, position }) => sql`(${id}::uuid, ${position}::integer)`),
        sql`, `,
      );
      await exec.execute(sql`
        update ${homeWidget} set "position" = placed.position
        from (values ${values}) as placed(id, position)
        where ${homeWidget.workspaceId} = ${workspaceId}
          and ${homeWidget.memberId} = ${memberId}
          and ${homeWidget.id} = placed.id`);
    },

    async deleteWidgets(workspaceId, memberId, ids) {
      if (ids.length === 0) return;
      await exec
        .delete(homeWidget)
        .where(and(memberLayout(workspaceId, memberId), inArray(homeWidget.id, [...ids])));
    },
  };
}

/** A member who leaves a workspace takes their home with them. */
export function createDrizzleMemberHomes(exec: HostDbExecutor): MemberHomes {
  return {
    async removeHome(workspaceId, memberId) {
      await exec.delete(homeWidget).where(memberLayout(workspaceId, memberId));
      await exec.delete(homeLayout).where(layoutMark(workspaceId, memberId));
    },
  };
}
