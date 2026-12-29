import { cn } from "@anbase/ui";
import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";
import type { CatalogEntry } from "@/features/apps/api";

type CatalogTool = CatalogEntry["tools"][number];

const TOOL_GROUPS = ["read", "write", "delete"] as const;
type ToolGroup = (typeof TOOL_GROUPS)[number];

const GROUP_LABEL_KEYS = {
  read: "toolAccess.read",
  write: "toolAccess.write",
  delete: "toolDestructive",
} as const satisfies Record<ToolGroup, string>;

function groupOf(tool: CatalogTool): ToolGroup {
  if (tool.destructive) return "delete";
  return tool.access;
}

export interface ToolSummaryProps {
  readonly tools: CatalogEntry["tools"];
}

/** What an agent can do with the app over MCP, grouped by whether a tool reads, changes or deletes. */
export function ToolSummary({ tools }: ToolSummaryProps) {
  const t = useTranslations("addApps");
  const headingId = useId();
  if (!tools.length) return null;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h3 className="font-bold text-[13px] text-muted-foreground" id={headingId}>
        {t("agentsCan")}
      </h3>
      {TOOL_GROUPS.map((group) => {
        const inGroup = tools.filter((tool) => groupOf(tool) === group);
        if (!inGroup.length) return null;
        return (
          <details className="group/tools" key={group}>
            <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-lg py-1 font-semibold text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <ChevronRight
                aria-hidden
                className="size-4 text-muted-foreground transition-transform group-open/tools:rotate-90"
              />
              <span className={cn(group === "delete" && "text-destructive")}>
                {t(GROUP_LABEL_KEYS[group])}
              </span>
              <span className="font-normal text-muted-foreground">{inGroup.length}</span>
            </summary>
            <ul className="flex flex-col gap-1.5 ps-5.5 pt-1 pb-2 text-sm">
              {inGroup.map((tool) => (
                <li className="min-w-0 truncate" key={tool.name}>
                  {tool.title}
                </li>
              ))}
            </ul>
          </details>
        );
      })}
    </section>
  );
}
