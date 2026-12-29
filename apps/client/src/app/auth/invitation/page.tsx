import { SENT_LINKS } from "@khizana/shared/sent-links";
import { InvitationActions } from "@/components/auth/invitation-actions";
import { signInPath } from "@/lib/routes";
import { getSignedInUser } from "@/lib/server/session";

// Organization invitations link here, at SENT_LINKS.invitation.published:
// move this file with it. Copy comes from the auth config's messages.
const INVITATION_ID = /^[A-Za-z0-9_-]{1,128}$/;

type SearchParams = Record<string, string | string[] | undefined>;

function invitationId(value: SearchParams[string]): string | null {
  if (typeof value !== "string" || !INVITATION_ID.test(value)) return null;
  return value;
}

export default async function InvitationPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const query = SENT_LINKS.invitation.query;
  const id = invitationId((await searchParams)[query]);
  const isSignedIn = (await getSignedInUser()) !== null;
  const returnTo = `${SENT_LINKS.invitation.published}?${new URLSearchParams({ [query]: id ?? "" })}`;
  return (
    <main className="flex h-full flex-1 flex-col items-center justify-center">
      <InvitationActions invitationId={id} signInHref={isSignedIn ? null : signInPath(returnTo)} />
    </main>
  );
}
