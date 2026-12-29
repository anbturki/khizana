import { DEFAULT_MEMBERSHIP_GUARD } from "@anbase/auth";
import { loadEnv } from "@anbase/env";
import { config } from "@khizana/shared/config";
import { isReservedWorkspaceSlug, PERSONAL_WORKSPACE_SLUG_PREFIX } from "@khizana/shared/host";
import { pageUrl, SENT_LINKS } from "@khizana/shared/sent-links";
import { APIError, type AuthContext, type BetterAuthPlugin, type User } from "better-auth";
import { createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { organization } from "better-auth/plugins";
import { adminAc, memberAc, ownerAc } from "better-auth/plugins/organization/access";
import { z } from "zod";
import { sendAuthEmail } from "./auth-email";

// Highest first: the organization guard ranks a role by its position.
export const ORGANIZATION_ROLES = ["owner", "editor", "viewer"] as const;
export type OrganizationRole = (typeof ORGANIZATION_ROLES)[number];

// better-auth protects its creatorRole, while ranks go by position: the
// creator role is always the highest.
export const CREATOR_ROLE = ORGANIZATION_ROLES[0];

// better-auth stores several roles comma-joined.
export const ROLE_SEPARATOR = DEFAULT_MEMBERSHIP_GUARD.roleSeparator;

export const MEMBER_MODEL = "member";
const USER_MODEL = "user";
const INVITATION_MODEL = "invitation";
const ORGANIZATION_MODEL = "organization";

const MEMBERSHIP_LIMIT = 100;
const INVITATION_EXPIRES_IN_SECONDS = 172800;

// better-auth's built-in permission sets, by rank: change a role's set here.
const ROLE_PERMISSIONS = {
  owner: ownerAc,
  editor: adminAc,
  viewer: memberAc,
} satisfies Record<OrganizationRole, unknown>;

function refuse(status: ConstructorParameters<typeof APIError>[0], message: string): never {
  throw new APIError(status, { message });
}

function rolesIn(stored: string): string[] {
  return stored
    .split(ROLE_SEPARATOR)
    .map((role) => role.trim())
    .filter((role) => role !== "");
}

const RANKED_ROLES: readonly string[] = ORGANIZATION_ROLES;

function rankOf(role: string): number {
  return RANKED_ROLES.indexOf(role);
}

// better-auth also accepts its own owner, admin and member names whatever
// roles are configured.
function assertKnownRoles(roles: readonly string[]): void {
  const unknown = roles.filter((role) => rankOf(role) === -1);
  if (unknown.length) {
    refuse("BAD_REQUEST", `Unknown organization role: ${unknown.join(", ")}.`);
  }
}

const LOCAL_WEB_APP_URL = "http://localhost:3960";

const env = loadEnv(
  z.object({
    WEB_APP_URL: z.union([z.url(), z.literal("")]).optional(),
  }),
);

// Invitation links point at the web app, so a deployed backend without its
// URL fails at startup instead of mailing links to the local default.
function webAppUrl(): string {
  if (env.WEB_APP_URL) return env.WEB_APP_URL;
  if (config.env.isProduction) {
    throw new Error("WEB_APP_URL must be set in production: invitation links point at it.");
  }
  return LOCAL_WEB_APP_URL;
}

const WEB_APP_URL = webAppUrl();

const INVITATION_EMAIL = {
  subject: "You're invited to join an organization",
  html: (organization: string, url: string) =>
    `<p>You're invited to join <strong>${organization}</strong>.</p><p><a href="${url}">Open the invitation</a></p>`,
} as const;

const HTML_ESCAPES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

// An organization's name is whatever its creator typed.
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character] ?? character);
}

// A page on the web origin (SENT_LINKS), never the api mount.
function invitationUrl(invitationId: string): string {
  const link = SENT_LINKS.invitation;
  const url = new URL(pageUrl("invitation", WEB_APP_URL));
  url.searchParams.set(link.query, invitationId);
  return url.toString();
}

const RESERVED_SLUG = "That workspace address is reserved. Choose another.";

function assertSlugAvailable(slug: string | undefined): void {
  if (slug !== undefined && isReservedWorkspaceSlug(slug)) refuse("BAD_REQUEST", RESERVED_SLUG);
}

const organizationPlugin = organization({
  creatorRole: CREATOR_ROLE,
  roles: ROLE_PERMISSIONS,
  membershipLimit: MEMBERSHIP_LIMIT,
  invitationExpiresIn: INVITATION_EXPIRES_IN_SECONDS,
  // Accepting or declining by id needs a verified email address.
  requireEmailVerificationOnInvitation: true,
  sendInvitationEmail: async ({ id, email, organization }) =>
    sendAuthEmail(
      email,
      INVITATION_EMAIL.subject,
      INVITATION_EMAIL.html(escapeHtml(organization.name), invitationUrl(id)),
    ),
  organizationHooks: {
    beforeCreateOrganization: async ({ organization }) => {
      assertSlugAvailable(organization.slug);
    },
    beforeUpdateOrganization: async ({ organization }) => {
      assertSlugAvailable(organization.slug);
    },
    beforeCreateInvitation: async ({ invitation }) => {
      assertKnownRoles(rolesIn(invitation.role));
    },
    beforeAddMember: async ({ member }) => {
      assertKnownRoles(rolesIn(member.role));
    },
    beforeUpdateMemberRole: async ({ newRole }) => {
      assertKnownRoles(rolesIn(newRole));
    },
  },
});

const ROLE_CHANGE_PATHS = {
  invite: "/organization/invite-member",
  update: "/organization/update-member-role",
  remove: "/organization/remove-member",
  cancel: "/organization/cancel-invitation",
} as const;

type RoleChangePath = (typeof ROLE_CHANGE_PATHS)[keyof typeof ROLE_CHANGE_PATHS];

const GUARDED_PATHS: readonly string[] = Object.values(ROLE_CHANGE_PATHS);

const EMAIL_MARKER = "@";
const PENDING_INVITATION = "pending";

const ABOVE_OWN_ROLE = "You can't give a role above your own.";
const ABOVE_OWN_MEMBER = "You can't change a member ranked above you.";
const ABOVE_OWN_INVITATION = "You can't cancel an invitation to a role above your own.";

interface MemberRow {
  readonly id: string;
  readonly role: string;
}

interface UserRow {
  readonly id: string;
}

interface InvitationRow {
  readonly organizationId: string;
  readonly role: string | null;
}

type Adapter = AuthContext["adapter"];

interface RankCheck {
  readonly adapter: Adapter;
  readonly organizationId: string;
  readonly actorRank: number;
  readonly body: unknown;
}

function field(value: unknown, key: string): unknown {
  if (typeof value !== "object" || value === null) return undefined;
  return Object.getOwnPropertyDescriptor(value, key)?.value;
}

function stringField(value: unknown, key: string): string | null {
  const found = field(value, key);
  return typeof found === "string" && found !== "" ? found : null;
}

function requestedRoles(role: unknown): string[] {
  if (typeof role === "string") return rolesIn(role);
  if (!Array.isArray(role)) return [];
  return role.flatMap((item) => (typeof item === "string" ? rolesIn(item) : []));
}

// The highest rank among the roles; one past the lowest when none is known.
function highestRank(roles: readonly string[]): number {
  const ranks = roles.map(rankOf).filter((rank) => rank !== -1);
  return ranks.length ? Math.min(...ranks) : ORGANIZATION_ROLES.length;
}

function outranks(stored: string | null, actorRank: number): boolean {
  return stored !== null && highestRank(rolesIn(stored)) < actorRank;
}

function memberOf(
  adapter: Adapter,
  organizationId: string,
  userId: string,
): Promise<MemberRow | null> {
  return adapter.findOne<MemberRow>({
    model: MEMBER_MODEL,
    where: [
      { field: "organizationId", value: organizationId },
      { field: "userId", value: userId },
    ],
  });
}

function memberById(adapter: Adapter, id: string): Promise<MemberRow | null> {
  return adapter.findOne<MemberRow>({
    model: MEMBER_MODEL,
    where: [{ field: "id", value: id }],
  });
}

function invitationById(adapter: Adapter, id: string): Promise<InvitationRow | null> {
  return adapter.findOne<InvitationRow>({
    model: INVITATION_MODEL,
    where: [{ field: "id", value: id }],
  });
}

// removeMember reads memberIdOrEmail: an email names a member of the
// organization, anything else a member id.
async function memberByIdOrEmail(
  adapter: Adapter,
  organizationId: string,
  idOrEmail: string,
): Promise<MemberRow | null> {
  if (!idOrEmail.includes(EMAIL_MARKER)) return memberById(adapter, idOrEmail);
  const user = await adapter.findOne<UserRow>({
    model: USER_MODEL,
    where: [{ field: "email", value: idOrEmail.toLowerCase() }],
  });
  return user ? memberOf(adapter, organizationId, user.id) : null;
}

// With resend, createInvitation renews the pending invitation it finds and
// ignores the body's role, so that stored role is the one to rank.
async function checkInvite(check: RankCheck): Promise<void> {
  const email = stringField(check.body, "email");
  if (!field(check.body, "resend") || email === null) return;
  const pending = await check.adapter.findMany<InvitationRow>({
    model: INVITATION_MODEL,
    where: [
      { field: "email", value: email.toLowerCase() },
      { field: "organizationId", value: check.organizationId },
      { field: "status", value: PENDING_INVITATION },
    ],
  });
  if (pending.some((invitation) => outranks(invitation.role, check.actorRank))) {
    refuse("FORBIDDEN", ABOVE_OWN_ROLE);
  }
}

async function checkUpdate(check: RankCheck): Promise<void> {
  const memberId = stringField(check.body, "memberId");
  const target = memberId === null ? null : await memberById(check.adapter, memberId);
  if (outranks(target?.role ?? null, check.actorRank)) refuse("FORBIDDEN", ABOVE_OWN_MEMBER);
}

async function checkRemove(check: RankCheck): Promise<void> {
  const idOrEmail = stringField(check.body, "memberIdOrEmail");
  const target =
    idOrEmail === null
      ? null
      : await memberByIdOrEmail(check.adapter, check.organizationId, idOrEmail);
  if (outranks(target?.role ?? null, check.actorRank)) refuse("FORBIDDEN", ABOVE_OWN_MEMBER);
}

async function checkCancel(check: RankCheck): Promise<void> {
  const invitationId = stringField(check.body, "invitationId");
  const invitation =
    invitationId === null ? null : await invitationById(check.adapter, invitationId);
  if (outranks(invitation?.role ?? null, check.actorRank)) {
    refuse("FORBIDDEN", ABOVE_OWN_INVITATION);
  }
}

const TARGET_CHECKS = {
  [ROLE_CHANGE_PATHS.invite]: checkInvite,
  [ROLE_CHANGE_PATHS.update]: checkUpdate,
  [ROLE_CHANGE_PATHS.remove]: checkRemove,
  [ROLE_CHANGE_PATHS.cancel]: checkCancel,
} as const satisfies Record<RoleChangePath, (check: RankCheck) => Promise<void>>;

function isGuardedPath(path: string | undefined): path is RoleChangePath {
  return path !== undefined && GUARDED_PATHS.includes(path);
}

// Resolved exactly as each handler resolves it: cancelInvitation from the
// invitation, the others from the body or, when that is missing or empty
// (`||`), the session's active organization.
async function organizationOf(
  adapter: Adapter,
  path: RoleChangePath,
  body: unknown,
  session: unknown,
): Promise<string | null> {
  if (path === ROLE_CHANGE_PATHS.cancel) {
    const invitationId = stringField(body, "invitationId");
    if (invitationId === null) return null;
    return (await invitationById(adapter, invitationId))?.organizationId ?? null;
  }
  return stringField(body, "organizationId") ?? stringField(session, "activeOrganizationId");
}

const roleRankGuard = {
  id: "organization-role-rank",
  hooks: {
    before: [
      {
        matcher: (context) => isGuardedPath(context.path),
        handler: createAuthMiddleware(async (context) => {
          const { path } = context;
          if (!isGuardedPath(path)) return;
          const session = await getSessionFromCtx(context);
          // No session: better-auth's session middleware refuses the call.
          if (!session) return;
          const { adapter } = context.context;
          const organizationId = await organizationOf(adapter, path, context.body, session.session);
          // Never let a call through unchecked.
          if (organizationId === null) {
            refuse("FORBIDDEN", "No organization to check your role in.");
          }
          const actor = await memberOf(adapter, organizationId, session.user.id);
          if (!actor) refuse("FORBIDDEN", "You are not a member of this organization.");
          const actorRank = highestRank(rolesIn(actor.role));
          const roles = requestedRoles(field(context.body, "role"));
          assertKnownRoles(roles);
          if (roles.some((role) => rankOf(role) < actorRank)) {
            refuse("FORBIDDEN", ABOVE_OWN_ROLE);
          }
          await TARGET_CHECKS[path]({
            adapter,
            organizationId,
            actorRank,
            body: context.body,
          });
        }),
      },
    ],
  },
} satisfies BetterAuthPlugin;

// Every new user gets an organization of their own, owned as CREATOR_ROLE.
// It is written straight to the tables, so organizationHooks (beforeAddMember,
// afterCreateOrganization) do not run for it.
const PERSONAL_ORGANIZATION = {
  slugPrefix: PERSONAL_WORKSPACE_SLUG_PREFIX,
  // OTP and magic-link sign-ups have no name: fall back to the email's local part.
  name: (user: User) => user.name || (user.email.split("@")[0] ?? user.email),
} as const;

interface CreatedOrganization {
  readonly id: string;
}

const personalOrganization = {
  id: "personal-organization",
  init: (context) => ({
    options: {
      databaseHooks: {
        user: {
          create: {
            after: async (user) => {
              await context.adapter.transaction(async (adapter) => {
                const now = new Date();
                const created = await adapter.create<
                  { name: string; slug: string; createdAt: Date },
                  CreatedOrganization
                >({
                  model: ORGANIZATION_MODEL,
                  data: {
                    name: PERSONAL_ORGANIZATION.name(user),
                    slug: `${PERSONAL_ORGANIZATION.slugPrefix}${user.id}`,
                    createdAt: now,
                  },
                });
                await adapter.create({
                  model: MEMBER_MODEL,
                  data: {
                    organizationId: created.id,
                    userId: user.id,
                    role: CREATOR_ROLE,
                    createdAt: now,
                  },
                });
              });
            },
          },
        },
      },
    },
  }),
} satisfies BetterAuthPlugin;

export const organizationPlugins = [
  organizationPlugin,
  roleRankGuard,
  personalOrganization,
] as const;
