import Link from "next/link";
import { getTranslations } from "next-intl/server";

// better-auth sends a failed sign-in here as ?error=<code> (onAPIError.errorURL in the backend's
// auth config), at SENT_LINKS.errorPage.published: move this file with it.
const SIGN_IN_PATH = "/sign-in";
const ERROR_CODE = /^[A-Za-z0-9_-]+$/;
const UNKNOWN_ERROR = "UNKNOWN";

const REASONS = {
  INVALID_TOKEN: "usedLink",
  EXPIRED_TOKEN: "usedLink",
  ATTEMPTS_EXCEEDED: "usedLink",
  SIGN_UP_NOT_ALLOWED: "refused",
} as const;

type SearchParams = Record<string, string | string[] | undefined>;

function errorCode(value: SearchParams[string]): string {
  if (typeof value !== "string" || !ERROR_CODE.test(value)) return UNKNOWN_ERROR;
  return value;
}

function reasonOf(code: string) {
  return Object.hasOwn(REASONS, code) ? REASONS[code as keyof typeof REASONS] : "other";
}

export default async function AuthErrorPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const code = errorCode((await searchParams).error);
  const t = await getTranslations("signIn.failed");
  return (
    <main className="flex h-full flex-1 flex-col items-center justify-center">
      <h1>{t("title")}</h1>
      <p>{t(reasonOf(code), { code })}</p>
      <Link href={SIGN_IN_PATH}>{t("back")}</Link>
    </main>
  );
}
