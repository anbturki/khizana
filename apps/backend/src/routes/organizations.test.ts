import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { ForbiddenError, NotFoundError } from "@anbase/errors";
import { database, invitation, member, organization } from "@khizana/db";
import { RESERVED_WORKSPACE_SLUGS } from "@khizana/shared/host";
import { SENT_LINKS } from "@khizana/shared/sent-links";
import { and, eq } from "drizzle-orm";
import { ORGANIZATION_ROLES } from "../lib/auth-organization";
import { organizationGuard } from "../lib/organization-guard";
import {
  get,
  post,
  signInWithEmailCode,
  testAddresses,
  WEB_ORIGIN,
  watchOutbox,
} from "./testing/auth-flows";
import {
  accept,
  HTTP_STATUS,
  invitationIdSentTo,
  invitationLinkSentTo,
  invite,
  isMembership,
  join,
  membershipIn,
  membershipsOf,
  membersOf,
  ORGANIZATION_PATHS,
  personalOrganizationOf,
  type SignedInUser,
  signUp,
} from "./testing/organization-flows";

const outbox = watchOutbox();
const addresses = testAddresses("organizations");
const [OWNER, EDITOR, VIEWER] = ORGANIZATION_ROLES;
const BETTER_AUTH_ADMIN_ROLE = "admin";
const PERSONAL_SLUG_PREFIX = "personal-";
const INTERNAL_MOUNT = "/api/";

afterAll(async () => {
  outbox.restore();
  await addresses.cleanUp();
});

function newUser(): Promise<SignedInUser> {
  return signUp(outbox, addresses.next());
}

async function pendingInvitationsFor(organizationId: string, address: string) {
  return database.db
    .select()
    .from(invitation)
    .where(and(eq(invitation.organizationId, organizationId), eq(invitation.email, address)));
}

async function setRole(organizationId: string, userId: string, role: string): Promise<void> {
  await database.db.update(member).set({ role }).where(isMembership(organizationId, userId));
}

function listMembers(caller: SignedInUser, organizationId: string): Promise<Response> {
  const query = new URLSearchParams({ organizationId });
  return get(`${ORGANIZATION_PATHS.listMembers}?${query}`, caller.cookie);
}

describe("personal organization on sign-up", () => {
  test("a new user gets exactly one organization, with themselves as its only member and owner", async () => {
    const person = await newUser();

    const memberships = await membershipsOf(person.userId);
    expect(memberships).toHaveLength(1);
    expect(memberships[0]?.role).toBe(OWNER);

    const organizationId = await personalOrganizationOf(person.userId);
    expect(await membersOf(organizationId)).toHaveLength(1);
    const [created] = await database.db
      .select()
      .from(organization)
      .where(eq(organization.id, organizationId));
    expect(created?.slug).toBe(`${PERSONAL_SLUG_PREFIX}${person.userId}`);
  });

  test("signing in again does not create a second one", async () => {
    const person = await newUser();
    await signInWithEmailCode(outbox, person.address);

    expect(await membershipsOf(person.userId)).toHaveLength(1);
  });
});

describe("roles and invitations", () => {
  let owner: SignedInUser;
  let editor: SignedInUser;
  let viewer: SignedInUser;
  let outsider: SignedInUser;
  let organizationId: string;

  beforeAll(async () => {
    owner = await newUser();
    editor = await newUser();
    viewer = await newUser();
    outsider = await newUser();
    organizationId = await personalOrganizationOf(owner.userId);
    await join(outbox, owner, organizationId, editor, EDITOR);
    await join(outbox, owner, organizationId, viewer, VIEWER);
  });

  test("the invitation email links to the published page on the web origin, never the internal mount", async () => {
    const invitee = addresses.next();
    const sent = await invite(owner, organizationId, invitee, VIEWER);
    expect(sent.status).toBe(HTTP_STATUS.ok);

    const link = invitationLinkSentTo(outbox, invitee);
    expect(link.origin).toBe(WEB_ORIGIN);
    expect(link.pathname).toBe(SENT_LINKS.invitation.published);
    expect(link.toString()).not.toContain(INTERNAL_MOUNT);
    expect(link.searchParams.get(SENT_LINKS.invitation.query)).toBe(
      invitationIdSentTo(outbox, invitee),
    );
  });

  test("an accepted invitation makes the invitee a member with the invited role", async () => {
    const membership = await membershipIn(organizationId, viewer.userId);
    expect(membership?.role).toBe(VIEWER);
  });

  test("a viewer cannot invite (403), and no invitation is stored", async () => {
    const invitee = addresses.next();
    const refused = await invite(viewer, organizationId, invitee, VIEWER);

    expect(refused.status).toBe(HTTP_STATUS.forbidden);
    expect(await pendingInvitationsFor(organizationId, invitee)).toHaveLength(0);
  });

  test("control: the same user can invite once their role is editor", async () => {
    const promoted = await newUser();
    await join(outbox, owner, organizationId, promoted, VIEWER);
    const invitee = addresses.next();

    expect((await invite(promoted, organizationId, invitee, VIEWER)).status).toBe(
      HTTP_STATUS.forbidden,
    );
    await setRole(organizationId, promoted.userId, EDITOR);
    expect((await invite(promoted, organizationId, invitee, VIEWER)).status).toBe(HTTP_STATUS.ok);
  });

  test("an editor cannot invite an owner (403)", async () => {
    const invitee = addresses.next();
    const refused = await invite(editor, organizationId, invitee, OWNER);

    expect(refused.status).toBe(HTTP_STATUS.forbidden);
    expect(await pendingInvitationsFor(organizationId, invitee)).toHaveLength(0);
  });

  test("control: an editor can invite an editor and a viewer", async () => {
    for (const role of [EDITOR, VIEWER]) {
      const sent = await invite(editor, organizationId, addresses.next(), role);
      expect(sent.status).toBe(HTTP_STATUS.ok);
    }
  });

  test("an editor cannot promote a member to owner (403)", async () => {
    const viewerMembership = await membershipIn(organizationId, viewer.userId);
    const refused = await post(
      ORGANIZATION_PATHS.updateRole,
      { memberId: viewerMembership?.id, role: OWNER, organizationId },
      editor.cookie,
    );

    expect(refused.status).toBe(HTTP_STATUS.forbidden);
  });

  test("an editor cannot remove the owner (403)", async () => {
    const refused = await post(
      ORGANIZATION_PATHS.removeMember,
      { memberIdOrEmail: owner.address, organizationId },
      editor.cookie,
    );

    expect(refused.status).toBe(HTTP_STATUS.forbidden);
    expect(await membershipsOf(owner.userId)).toHaveLength(1);
  });

  test("a role outside owner, editor and viewer is refused, better-auth's own admin included", async () => {
    const refused = await invite(owner, organizationId, addresses.next(), BETTER_AUTH_ADMIN_ROLE);

    expect(refused.status).toBe(HTTP_STATUS.badRequest);
  });

  test("a non-member cannot invite into the organization (403)", async () => {
    const invitee = addresses.next();
    const refused = await invite(outsider, organizationId, invitee, VIEWER);

    expect(refused.status).toBe(HTTP_STATUS.forbidden);
    expect(await pendingInvitationsFor(organizationId, invitee)).toHaveLength(0);
  });

  test("a non-member cannot list the organization's members (403)", async () => {
    expect((await listMembers(outsider, organizationId)).status).toBe(HTTP_STATUS.forbidden);
  });

  test("control: a viewer can list the members", async () => {
    expect((await listMembers(viewer, organizationId)).status).toBe(HTTP_STATUS.ok);
  });

  test("an invitation cannot be accepted by someone it was not sent to", async () => {
    const invitee = addresses.next();
    await invite(owner, organizationId, invitee, VIEWER);

    const refused = await accept(outsider, invitationIdSentTo(outbox, invitee));

    expect(refused.status).toBe(HTTP_STATUS.forbidden);
    expect(await membershipsOf(outsider.userId)).toHaveLength(1);
  });
});

describe("organizationGuard", () => {
  let owner: SignedInUser;
  let viewer: SignedInUser;
  let outsider: SignedInUser;
  let organizationId: string;

  beforeAll(async () => {
    owner = await newUser();
    viewer = await newUser();
    outsider = await newUser();
    organizationId = await personalOrganizationOf(owner.userId);
    await join(outbox, owner, organizationId, viewer, VIEWER);
  });

  test("a non-member gets not found, so the organization's existence is not revealed", async () => {
    const attempt = organizationGuard.require({ organizationId, userId: outsider.userId });

    await expect(attempt).rejects.toBeInstanceOf(NotFoundError);
  });

  test("a member of another organization gets not found here", async () => {
    const theirs = await personalOrganizationOf(outsider.userId);
    const attempt = organizationGuard.require({ organizationId: theirs, userId: owner.userId });

    await expect(attempt).rejects.toBeInstanceOf(NotFoundError);
  });

  test("a member below the required role gets forbidden", async () => {
    const attempt = organizationGuard.require({
      organizationId,
      userId: viewer.userId,
      minimumRole: EDITOR,
    });

    await expect(attempt).rejects.toBeInstanceOf(ForbiddenError);
  });

  test("control: members at or above the required role pass with their role", async () => {
    const asViewer = await organizationGuard.require({
      organizationId,
      userId: viewer.userId,
      minimumRole: VIEWER,
    });
    const asOwner = await organizationGuard.require({
      organizationId,
      userId: owner.userId,
      minimumRole: EDITOR,
    });

    expect(asViewer.role).toBe(VIEWER);
    expect(asOwner.role).toBe(OWNER);
  });

  test("a removed member loses access on the next check", async () => {
    const leaving = await newUser();
    await join(outbox, owner, organizationId, leaving, VIEWER);
    await organizationGuard.require({ organizationId, userId: leaving.userId });

    await database.db.delete(member).where(isMembership(organizationId, leaving.userId));

    const attempt = organizationGuard.require({ organizationId, userId: leaving.userId });
    await expect(attempt).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("reserved workspace slugs", () => {
  test.each([
    ...RESERVED_WORKSPACE_SLUGS,
  ])("creating a workspace with slug %s is refused", async (slug) => {
    const user = await newUser();

    const response = await post(ORGANIZATION_PATHS.create, { name: "Reserved", slug }, user.cookie);

    expect(response.status).toBe(HTTP_STATUS.badRequest);
  });

  test("renaming a workspace to a reserved slug is refused", async () => {
    const user = await newUser();
    const created = await post(
      ORGANIZATION_PATHS.create,
      { name: "Team", slug: `team-${user.userId}` },
      user.cookie,
    );
    const organizationId = (created.body as { id: string }).id;

    const response = await post(
      ORGANIZATION_PATHS.update,
      { organizationId, data: { slug: RESERVED_WORKSPACE_SLUGS[0] } },
      user.cookie,
    );

    expect(response.status).toBe(HTTP_STATUS.badRequest);
  });
});
