import { Button } from "@anbase/components";
import { cn } from "@anbase/ui";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { CATALOG_ACTIONS, type CatalogActionTarget } from "./use-catalog-action";

const SOFT = "bg-accent font-semibold text-accent-foreground hover:bg-accent/80";

export interface CatalogActionButtonProps {
  readonly target: CatalogActionTarget;
  readonly appName: string;
  readonly className?: string;
  /** Replaces the short label, e.g. "Add to Personal" where there is room. */
  readonly label?: string;
}

/** Review is the primary action; Open and Add are soft. Each names its app for screen readers. */
export function CatalogActionButton({
  target,
  appName,
  className,
  label,
}: CatalogActionButtonProps) {
  const t = useTranslations("addApps");
  const primary = target.kind === CATALOG_ACTIONS.review;
  const text = label ?? t(`action.${target.kind}`);
  // A short label gets the app's name for screen readers; a long one already says enough.
  const named =
    label === undefined ? t(`actionNamed.${target.kind}`, { name: appName }) : undefined;
  const variant = primary ? "solid" : "ghost";
  const tone = primary ? "font-semibold" : SOFT;
  if ("href" in target) {
    return (
      <Button asChild className={cn(tone, className)} rounded="xl" variant={variant}>
        <Link aria-label={named} href={target.href}>
          {text}
        </Link>
      </Button>
    );
  }
  return (
    <Button
      aria-label={named}
      className={cn(tone, className)}
      onClick={target.run}
      rounded="xl"
      type="button"
      variant={variant}
    >
      {text}
    </Button>
  );
}
