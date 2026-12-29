import { type ReactNode, useId } from "react";

export const PANEL_SECTION_SIZES = ["section", "pane"] as const;
export type PanelSectionSize = (typeof PANEL_SECTION_SIZES)[number];

const TITLE_CLASSES = {
  section: "font-semibold text-base",
  // A phone's settings header already names the section.
  pane: "sr-only font-semibold text-[1.375rem] tracking-tight md:not-sr-only",
} as const satisfies Record<PanelSectionSize, string>;

const DESCRIPTION_CLASSES = {
  section: "text-muted-foreground text-sm",
  pane: "text-muted-foreground text-sm md:mt-1",
} as const satisfies Record<PanelSectionSize, string>;

export interface PanelSectionProps {
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly actions?: ReactNode;
  /** `pane` heads a settings section, which is the whole of its pane. */
  readonly size?: PanelSectionSize;
  readonly children: ReactNode;
}

/** A titled section: an h2 heading the section is labelled by. */
export function PanelSection({
  title,
  description,
  actions,
  size = "section",
  children,
}: PanelSectionProps) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex min-h-0 flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid min-w-0 flex-1 basis-48 gap-1">
          <h2 className={TITLE_CLASSES[size]} id={headingId}>
            {title}
          </h2>
          {description === undefined ? null : (
            <p className={DESCRIPTION_CLASSES[size]}>{description}</p>
          )}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}
