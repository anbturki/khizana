import { z } from "zod";

export const AUTH_METHODS = {
  google: "google",
  emailOtp: "email_otp",
  magicLink: "magic_link",
} as const;
export type AuthMethod = (typeof AUTH_METHODS)[keyof typeof AUTH_METHODS];

// With AUTH_METHODS unset: every built-in method.
export const DEFAULT_AUTH_METHODS = [
  AUTH_METHODS.google,
  AUTH_METHODS.emailOtp,
  AUTH_METHODS.magicLink,
] as const satisfies readonly AuthMethod[];

/** `GET /api/auth/sign-in-methods`: the methods the sign-in screen may offer. */
export const signInMethodsSchema = z.object({
  methods: z.array(z.enum(AUTH_METHODS)),
});
export type SignInMethods = z.infer<typeof signInMethodsSchema>;
