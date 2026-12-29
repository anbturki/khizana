"use client";

import { useTranslations } from "next-intl";
import { looksLikeColour, readTweaks } from "@/features/pages/canvas-tweaks";
import { PanelSection } from "./panel-section";
import { StyleField } from "./style-field";

const NAME_PREFIX = /^--/;

export interface TweaksSectionProps {
  readonly styles: string;
  readonly onTweak: (name: string, value: string) => void;
}

/** The custom properties the shared stylesheet sets on `:root`, editable one by one. */
export function TweaksSection({ styles, onTweak }: TweaksSectionProps) {
  const t = useTranslations("pages.canvas");
  const tweaks = readTweaks(styles);
  if (tweaks.length === 0) return null;
  return (
    <PanelSection title={t("tweaks")}>
      <div className="flex flex-col gap-2">
        {tweaks.map((tweak) => (
          <div className="flex flex-col gap-1" key={tweak.name}>
            <span className="truncate text-muted-foreground text-xs">
              {tweak.name.replace(NAME_PREFIX, "")}
            </span>
            <StyleField
              label={t("tweakLabel", { name: tweak.name })}
              onCommit={(value) => onTweak(tweak.name, value)}
              placeholder=""
              short={
                <span
                  className="size-4 rounded bg-well"
                  style={
                    looksLikeColour(tweak.value) ? { backgroundColor: tweak.value } : undefined
                  }
                />
              }
              value={tweak.value}
            />
          </div>
        ))}
      </div>
    </PanelSection>
  );
}
