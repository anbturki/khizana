import { Card, CardContent } from "@anbase/components";
import { cn } from "@anbase/ui";
import type { ReactNode } from "react";

// The pages under /auth are generated (invitation, error) and render bare
// elements; this frame gives them the sign-in page's card, type and controls
// until the generator ships styled screens.
const GENERATED_PAGE_STYLES = [
  "[&_main]:gap-3 [&_main]:text-center",
  "[&_h1]:font-semibold [&_h1]:text-lg",
  "[&_p]:text-muted-foreground [&_p]:text-sm",
  "[&_code]:font-mono [&_code]:text-foreground",
  "[&_a]:font-medium [&_a]:text-primary-text [&_a]:underline-offset-4 [&_a:hover]:underline",
  "[&_button]:inline-flex [&_button]:h-(--control-height-md) [&_button]:items-center",
  "[&_button]:rounded-md [&_button]:border [&_button]:border-border [&_button]:px-4",
  "[&_button]:font-medium [&_button]:text-sm [&_button:disabled]:opacity-50",
  "[&_button:first-child]:bg-primary [&_button:first-child]:text-primary-foreground",
  "[&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-ring",
].join(" ");

export default function AuthPagesLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-auto p-6">
      <Card className="w-full max-w-sm">
        <CardContent className={cn("py-6", GENERATED_PAGE_STYLES)}>{children}</CardContent>
      </Card>
    </div>
  );
}
