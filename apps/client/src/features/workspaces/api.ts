import { WORKSPACE_ROLES, type WorkspaceRole } from "@khizana/shared/host";
import { z } from "zod";
import { authClient } from "@/lib/auth-client";
import { type ContractResponse, contractRequest } from "@/lib/contract-fetch";
import { listEnvelope } from "@/lib/list-envelope";

// Every change goes through the host's /api/workspaces routes, which record
// activity. They are not in the api's exported type on this branch yet, so
// each call is checked against its contract. Two reads stay on the auth
// service: the slug a web URL carries, and pending invitations, which the
// host routes do not list.

const WORKSPACES_PATH = "/api/workspaces";
// A workspace has at most 100 members (MEMBERSHIP_LIMIT), the api's largest page.
const MEMBERS_PAGE_SIZE = 100;
export const WORKSPACE_NAME_MAX_CHARS = 100;

interface AuthResult<T> {
  readonly data: T | null;
  readonly error: { readonly status: number; readonly message?: string } | null;
}

function fromAuthResult<T>(result: AuthResult<T>): ContractResponse<T> {
  if (result.error === null) return { data: result.data, error: null };
  return { data: null, error: { status: result.error.status, value: result.error } };
}

function workspacePath(workspaceId: string, ...segments: string[]): string {
  const parts = [workspaceId, ...segments].map(encodeURIComponent);
  return `${WORKSPACES_PATH}/${parts.join("/")}`;
}

const createdSchema = z.object({ id: z.string(), name: z.string() });
const memberSchema = z.object({
  id: z.string(),
  userId: z.string(),
  name: z.string(),
  email: z.string(),
  role: z.enum(WORKSPACE_ROLES),
  joinedAt: z.string(),
});
const membersSchema = listEnvelope(memberSchema);
const acknowledged = z.unknown();

export type WorkspaceMember = z.output<typeof memberSchema>;

export interface CreatedWorkspace {
  readonly id: string;
  readonly slug: string;
}

export interface InviteInput {
  readonly email: string;
  readonly role: WorkspaceRole;
}

async function slugOf(workspaceId: string): Promise<ContractResponse<CreatedWorkspace>> {
  const found = fromAuthResult(
    await authClient.organization.getFullOrganization({
      query: { organizationId: workspaceId, membersLimit: 1 },
    }),
  );
  if (found.data === null) return { data: null, error: found.error };
  return { data: { id: found.data.id, slug: found.data.slug }, error: null };
}

export const workspacesApi = {
  members: (workspaceId: string) =>
    contractRequest(membersSchema, workspacePath(workspaceId, "members"), {
      query: { limit: MEMBERS_PAGE_SIZE },
    }),

  invitations: async (workspaceId: string) =>
    fromAuthResult(
      await authClient.organization.listInvitations({ query: { organizationId: workspaceId } }),
    ),

  /** Creates it, then reads back the slug its web URL uses. */
  create: async (name: string): Promise<ContractResponse<CreatedWorkspace>> => {
    const created = await contractRequest(createdSchema, WORKSPACES_PATH, {
      method: "POST",
      body: { name },
    });
    if (created.data === null) return { data: null, error: created.error };
    return slugOf(created.data.id);
  },

  invite: (workspaceId: string, input: InviteInput) =>
    contractRequest(acknowledged, workspacePath(workspaceId, "invitations"), {
      method: "POST",
      body: input,
    }),

  changeRole: (workspaceId: string, memberId: string, role: WorkspaceRole) =>
    contractRequest(acknowledged, workspacePath(workspaceId, "members", memberId), {
      method: "PATCH",
      body: { role },
    }),

  removeMember: (workspaceId: string, memberId: string) =>
    contractRequest(acknowledged, workspacePath(workspaceId, "members", memberId), {
      method: "DELETE",
    }),

  leave: (workspaceId: string) =>
    contractRequest(acknowledged, workspacePath(workspaceId, "leave"), { method: "POST" }),
};

type Invitations = NonNullable<Awaited<ReturnType<typeof workspacesApi.invitations>>["data"]>;
export type WorkspaceInvitation = Invitations[number];
