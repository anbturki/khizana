import type { MiniAppAccent } from "@khizana/shared/host";
import {
  Bookmark,
  BookOpen,
  Boxes,
  Briefcase,
  Dumbbell,
  FlaskConical,
  Languages,
  type LucideIcon,
  Mail,
  MessageSquare,
  Wallet,
  WandSparkles,
} from "lucide-react";

// Manifest `icon` values are Lucide icon names; an unknown name falls back to a generic glyph.
const APP_ICONS: Readonly<Record<string, LucideIcon>> = {
  bookmark: Bookmark,
  "book-open": BookOpen,
  briefcase: Briefcase,
  dumbbell: Dumbbell,
  "flask-conical": FlaskConical,
  languages: Languages,
  mail: Mail,
  "message-square": MessageSquare,
  wallet: Wallet,
  "wand-sparkles": WandSparkles,
};

export const FALLBACK_APP_ICON: LucideIcon = Boxes;

// Tailwind only generates classes it sees written out, so each tone is spelled in full.
// The colours are the --tint-* / --ink-* tokens in globals.css.
export const APP_TONES = {
  teal: "bg-tint-teal text-ink-teal",
  indigo: "bg-tint-indigo text-ink-indigo",
  amber: "bg-tint-amber text-ink-amber",
  olive: "bg-tint-olive text-ink-olive",
  rose: "bg-tint-rose text-ink-rose",
  slate: "bg-tint-slate text-ink-slate",
} as const satisfies Record<MiniAppAccent, string>;

export const APP_COVERS = {
  teal: "from-cover-from-teal to-cover-to-teal text-ink-teal",
  indigo: "from-cover-from-indigo to-cover-to-indigo text-ink-indigo",
  amber: "from-cover-from-amber to-cover-to-amber text-ink-amber",
  olive: "from-cover-from-olive to-cover-to-olive text-ink-olive",
  rose: "from-cover-from-rose to-cover-to-rose text-ink-rose",
  slate: "from-cover-from-slate to-cover-to-slate text-ink-slate",
} as const satisfies Record<MiniAppAccent, string>;

export function appIcon(iconName: string): LucideIcon {
  return APP_ICONS[iconName] ?? FALLBACK_APP_ICON;
}

export function appTone(accent: MiniAppAccent): string {
  return APP_TONES[accent];
}

/** The gradient and glyph colour of an app's placeholder cover. */
export function appCover(accent: MiniAppAccent): string {
  return APP_COVERS[accent];
}
