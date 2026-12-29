"use client";

import { type OrganizationPort, useAuthConfig, useOrganizationPort } from "@anbase/auth-ui";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";

const OUTCOMES = ["accepted", "declined"] as const;
type Outcome = (typeof OUTCOMES)[number];
const OUTCOME = {
  accepted: "accepted",
  declined: "declined",
} as const satisfies Record<Outcome, Outcome>;

const RESPONSES = {
  accepted: "acceptInvitation",
  declined: "rejectInvitation",
} as const satisfies Record<Outcome, keyof OrganizationPort>;

interface InvitationActionsProps {
  readonly invitationId: string | null;
  /** Where a signed-out visitor signs in first; null once signed in. */
  readonly signInHref: string | null;
}

export function InvitationActions({ invitationId, signInHref }: InvitationActionsProps) {
  const t = useTranslations("signIn");
  const organization = useOrganizationPort();
  const { messages, errorMessage, redirect } = useAuthConfig();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const outcomeMessages = {
    accepted: messages.invitationAccepted,
    declined: messages.invitationDeclined,
  } satisfies Record<Outcome, string>;

  async function respond(next: Outcome) {
    if (invitationId === null) return;
    setPending(true);
    setError(null);
    try {
      const result = await organization[RESPONSES[next]]({ invitationId });
      if (result.error) {
        setError(errorMessage(result.error));
        return;
      }
      setOutcome(next);
    } finally {
      setPending(false);
    }
  }

  if (invitationId !== null && signInHref !== null) {
    return (
      <>
        <h1>{messages.invitationTitle}</h1>
        <p>{messages.invitationPrompt}</p>
        <Link href={signInHref}>{t("metaTitle")}</Link>
      </>
    );
  }

  const status = outcome === null ? "" : outcomeMessages[outcome];

  return (
    <>
      <h1>{messages.invitationTitle}</h1>
      <p role="status">{status}</p>
      <p role="alert">{error ?? ""}</p>
      {invitationId === null ? <p>{messages.invitationInvalid}</p> : null}
      {invitationId !== null && outcome === null ? (
        <>
          <p>{messages.invitationPrompt}</p>
          <div className="flex gap-2">
            <button type="button" disabled={pending} onClick={() => respond(OUTCOME.accepted)}>
              {messages.invitationAccept}
            </button>
            <button type="button" disabled={pending} onClick={() => respond(OUTCOME.declined)}>
              {messages.invitationDecline}
            </button>
          </div>
        </>
      ) : null}
      {outcome === null ? null : (
        <Link href={redirect.fallback}>{messages.invitationContinue}</Link>
      )}
    </>
  );
}
