import { expect } from "bun:test";
import { database, member } from "@khizana/db";
import { SENT_LINKS } from "@khizana/shared/sent-links";
import { and, eq } from "drizzle-orm";
import type { OrganizationRole } from "../../lib/auth-organization";
import { type AuthResponse, type Outbox, post, signInWithEmailCode, userIdOf } from "./auth-flows";

export const HTTP_STATUS = {
  ok: 200,
  badRequest: 400,
  forbidden: 403,
  notFound: 404,
} as const;

export const ORGANIZATION_PATHS = {
  create: "/api/auth/organization/create",
  update: "/api/auth/organization/update",
  invite: "/api/auth/organization/invite-member",
  accept: "/api/auth/organization/accept-invitation",
  updateRole: "/api/auth/organization/update-member-role",
  removeMember: "/api/auth/organization/remove-member",
  listMembers: "/api/auth/organization/list-members",
} as const;

export interface SignedInUser {
  readonly address: string;
  readonly cookie: string;
  readonly userId: string;
}

export async function signUp(outbox: Outbox, address: string): Promise<SignedInUser> {
  const cookie = await signInWithEmailCode(outbox, address);
  return { address, cookie, userId: await userIdOf(address) };
}

export function isMembership(organizationId: string, userId: string) {
  return and(eq(member.organizationId, organizationId), eq(member.userId, userId));
}

export async function membershipIn(organizationId: string, userId: string) {
  const [membership] = await database.db
    .select()
    .from(member)
    .where(isMembership(organizationId, userId));
  return membership;
}

export function membershipsOf(userId: string) {
  return database.db.select().from(member).where(eq(member.userId, userId));
}

export function membersOf(organizationId: string) {
  return database.db.select().from(member).where(eq(member.organizationId, organizationId));
}

export async function personalOrganizationOf(userId: string): Promise<string> {
  const [only, ...others] = await membershipsOf(userId);
  if (only === undefined || others.length) {
    throw new Error(`User ${userId} does not belong to exactly one organization.`);
  }
  return only.organizationId;
}

export function invite(
  inviter: SignedInUser,
  organizationId: string,
  address: string,
  role: string,
): Promise<AuthResponse> {
  return post(ORGANIZATION_PATHS.invite, { email: address, role, organizationId }, inviter.cookie);
}

export function invitationLinkSentTo(outbox: Outbox, address: string): URL {
  return new URL(outbox.linkSentTo(address));
}

export function invitationIdSentTo(outbox: Outbox, address: string): string {
  const id = invitationLinkSentTo(outbox, address).searchParams.get(SENT_LINKS.invitation.query);
  if (id === null) throw new Error(`The last email to ${address} carries no invitation id.`);
  return id;
}

export function accept(invitee: SignedInUser, invitationId: string): Promise<AuthResponse> {
  return post(ORGANIZATION_PATHS.accept, { invitationId }, invitee.cookie);
}

/** Invites `newcomer` as `role` and accepts the emailed invitation. */
export async function join(
  outbox: Outbox,
  inviter: SignedInUser,
  organizationId: string,
  newcomer: SignedInUser,
  role: OrganizationRole,
): Promise<void> {
  const sent = await invite(inviter, organizationId, newcomer.address, role);
  expect(sent.status).toBe(HTTP_STATUS.ok);
  const accepted = await accept(newcomer, invitationIdSentTo(outbox, newcomer.address));
  expect(accepted.status).toBe(HTTP_STATUS.ok);
}
