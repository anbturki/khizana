import { buttonVariants } from "@anbase/components";
import Link from "next/link";

export interface ActionShapeProps {
  readonly data: { readonly label: string; readonly hint: string | null };
  /** Built by the host from the app's id; the app never supplies a URL. */
  readonly href: string;
}

export function ActionShape({ data, href }: ActionShapeProps) {
  return (
    <div className="flex flex-col items-start gap-2">
      <Link className={buttonVariants({ variant: "solid" })} href={href}>
        {data.label}
      </Link>
      {data.hint === null ? null : <p className="text-muted-foreground text-sm">{data.hint}</p>}
    </div>
  );
}
