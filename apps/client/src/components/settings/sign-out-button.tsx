"use client";

import { cn } from "@anbase/ui";
import { LogOut } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { signOut } from "@/features/session/sign-out";
import { SIGN_IN_PATH } from "@/lib/routes";

export function SignOutButton({ className }: { className?: string }) {
  const t = useTranslations("shell");
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    await signOut();
    window.location.assign(SIGN_IN_PATH);
  }

  return (
    <button
      className={cn(
        "flex items-center gap-3 rounded-xl px-3 py-2.5 font-medium text-sm",
        FOCUS_RING,
        className,
      )}
      disabled={signingOut}
      onClick={handleSignOut}
      type="button"
    >
      <LogOut aria-hidden className="size-5 rtl:-scale-x-100" />
      {signingOut ? t("signingOut") : t("signOut")}
    </button>
  );
}
