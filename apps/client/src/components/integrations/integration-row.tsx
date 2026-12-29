import { Badge, type BadgeTone } from "@anbase/components";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { GlyphTile } from "@/components/apps/glyph-tile";
import { SettingsRow } from "@/components/settings/settings-row";

export interface IntegrationBadge {
  readonly label: string;
  readonly tone: BadgeTone;
}

export interface IntegrationRowProps {
  readonly icon: LucideIcon;
  readonly tone: string;
  readonly name: string;
  readonly detail: ReactNode;
  readonly badge?: IntegrationBadge;
  /** Shown on wide screens; a phone gets one full-width action under the list instead. */
  readonly action?: ReactNode;
}

export function IntegrationRow({ icon, tone, name, detail, badge, action }: IntegrationRowProps) {
  return (
    <SettingsRow
      control={
        <>
          {badge === undefined ? null : (
            <Badge className="whitespace-nowrap" tone={badge.tone} variant="secondary">
              {badge.label}
            </Badge>
          )}
          {action === undefined ? null : <span className="hidden md:flex">{action}</span>}
        </>
      }
      label={
        <>
          <GlyphTile icon={icon} size="rail" tone={tone} />
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="font-medium text-[15px]">{name}</span>
            <span className="text-muted-foreground text-sm">{detail}</span>
          </span>
        </>
      }
    />
  );
}
