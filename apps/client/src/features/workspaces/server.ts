import { cache } from "react";
import { z } from "zod";
import { getAsUser } from "@/lib/server/api-origin";
import { type CurrentWorkspace, highestRole, personalSlug, type WorkspaceSummary } from "./model";

const LIST_PATH = "/api/auth/organization/list";
const FULL_PATH = "/api/auth/organization/get-full-organization";

const summarySchema = z.object({ id: z.string(), name: z.string(), slug: z.string() });
const fullSchema = summarySchema.extend({
  members: z.array(z.object({ userId: z.string(), role: z.string() })),
});

export async function listWorkspaces(): Promise<WorkspaceSummary[]> {
  const parsed = z.array(summarySchema).safeParse(await getAsUser(LIST_PATH));
  return parsed.success ? parsed.data : [];
}

/** The raw organization answer for `slug`; starts the request without waiting for who is asking. */
export const fetchWorkspace = cache(
  async (slug: string): Promise<unknown> => getAsUser(FULL_PATH, { organizationSlug: slug }),
);

/** The id of the workspace at `slug`, from the same answer the layout already fetched. */
export async function workspaceIdForSlug(slug: string): Promise<string | null> {
  const parsed = summarySchema.safeParse(await fetchWorkspace(slug));
  return parsed.success ? parsed.data.id : null;
}

/** The workspace at `slug` when the user is a member of it; null for unknown and foreign slugs alike. */
export function workspaceForUser(
  slug: string,
  userId: string,
  body: unknown,
): CurrentWorkspace | null {
  const parsed = fullSchema.safeParse(body);
  if (!parsed.success) return null;
  const membership = parsed.data.members.find((member) => member.userId === userId);
  const role = membership === undefined ? null : highestRole(membership.role);
  if (role === null) return null;
  const { id, name } = parsed.data;
  return { id, name, slug: parsed.data.slug, role, personal: slug === personalSlug(userId) };
}
