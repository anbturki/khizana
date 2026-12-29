import { type AuthMethod, signInMethodsSchema } from "@khizana/shared/schemas";
import { apiOrigin, cookieHeader, fetchAsVisitor } from "@/lib/server/api-origin";

const SIGN_IN_METHODS_PATH = "/api/auth/sign-in-methods";

/** The ways in the api has switched on, asked as the visitor; throws when it cannot say, so the page shows its error state. */
export async function getSignInMethods(): Promise<AuthMethod[]> {
  const url = new URL(SIGN_IN_METHODS_PATH, apiOrigin());
  const cookie = await cookieHeader();
  const headers = new Headers();
  if (cookie !== "") headers.set("cookie", cookie);
  const response = await fetchAsVisitor(url, { headers, cache: "no-store" });
  if (!response.ok) throw new Error(`Sign-in methods answered ${response.status}.`);
  return signInMethodsSchema.parse(await response.json()).methods;
}
