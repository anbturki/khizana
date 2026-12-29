import { authClient } from "@/lib/auth-client";

// @anbase/auth-ui's AuthPort has no sign-out group, so this is the one
// screen-facing call that reaches the auth client directly.
export async function signOut(): Promise<void> {
  await authClient.signOut();
}
