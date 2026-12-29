import type { ActiveOrganizationState, AuthPort } from "@anbase/auth-ui";
import { SENT_LINKS } from "@khizana/shared/sent-links";
import { authClient } from "./auth-client";

function toResult(res: { error: { message?: string; code?: string } | null }): {
  error: { message: string; code?: string } | null;
} {
  return {
    error: res.error
      ? {
          message: res.error.message ?? "Something went wrong.",
          code: res.error.code,
        }
      : null,
  };
}

function useActiveOrganization(): ActiveOrganizationState {
  const { data, isPending } = authClient.useActiveOrganization();
  if (!data) return { organization: null, isPending };
  return {
    organization: {
      id: data.id,
      name: data.name,
      slug: data.slug,
      logo: data.logo,
    },
    isPending,
  };
}

export const authPort: AuthPort = {
  emailCode: {
    send: async ({ identifier }) =>
      toResult(
        await authClient.emailOtp.sendVerificationOtp({
          email: identifier,
          type: "sign-in",
        }),
      ),
    verify: async ({ identifier, code }) =>
      toResult(await authClient.signIn.emailOtp({ email: identifier, otp: code })),
  },
  emailLink: {
    send: async ({ identifier, callbackUrl }) =>
      toResult(
        await authClient.signIn.magicLink({
          email: identifier,
          callbackURL: callbackUrl,
          errorCallbackURL: SENT_LINKS.errorPage.published,
        }),
      ),
  },
  social: {
    start: async ({ provider, callbackUrl }) =>
      toResult(
        await authClient.signIn.social({
          provider,
          callbackURL: callbackUrl,
        }),
      ),
  },
  organization: {
    useActive: useActiveOrganization,
    setActive: async ({ organizationId }) =>
      toResult(await authClient.organization.setActive({ organizationId })),
    acceptInvitation: async ({ invitationId }) =>
      toResult(await authClient.organization.acceptInvitation({ invitationId })),
    rejectInvitation: async ({ invitationId }) =>
      toResult(await authClient.organization.rejectInvitation({ invitationId })),
  },
};
