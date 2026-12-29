export const STEP = { email: "email", code: "code", link: "link" } as const;

export type SignInStep =
  | { readonly kind: typeof STEP.email }
  | { readonly kind: typeof STEP.code; readonly email: string }
  | { readonly kind: typeof STEP.link; readonly email: string };

export const EMAIL_STEP: SignInStep = { kind: STEP.email };
