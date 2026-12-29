import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { SignInScreen } from "@/components/sign-in/sign-in-screen";
import { getSignInMethods } from "@/features/session/server";
import { HOME_PATH } from "@/lib/routes";
import { getSignedInUser } from "@/lib/server/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("signIn");
  return { title: t("metaTitle") };
}

export default async function SignInPage() {
  if ((await getSignedInUser()) !== null) redirect(HOME_PATH);
  const methods = await getSignInMethods();
  return (
    <main className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-auto p-6">
      <SignInScreen methods={methods} />
    </main>
  );
}
