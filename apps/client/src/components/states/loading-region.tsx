import { StateRegion } from "@anbase/components";
import { LoaderCircle } from "lucide-react";

export function LoadingRegion({ label }: { label: string }) {
  return (
    <StateRegion>
      <div role="status" className="flex flex-col items-center gap-2 text-muted-foreground">
        <LoaderCircle aria-hidden className="size-5 animate-spin motion-reduce:animate-none" />
        <span className="text-sm">{label}</span>
      </div>
    </StateRegion>
  );
}
