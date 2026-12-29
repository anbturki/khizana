/** One custom property the shared stylesheet sets on `:root`. */
export interface Tweak {
  readonly name: string;
  readonly value: string;
}

const ROOT_BLOCK = /:root\s*\{([^}]*)\}/;
const DECLARATION = /(--[A-Za-z0-9_-]+)\s*:\s*([^;]*)/g;
export const MAX_TWEAKS = 24;

/** The custom properties of the stylesheet's first `:root` block, in order. */
export function readTweaks(styles: string): readonly Tweak[] {
  const block = ROOT_BLOCK.exec(styles)?.[1];
  if (block === undefined) return [];
  return [...block.matchAll(DECLARATION)]
    .map(([, name = "", value = ""]) => ({ name, value: value.trim() }))
    .slice(0, MAX_TWEAKS);
}

const VALUE_BREAKERS = /[;{}<]/g;

/** The stylesheet with one `:root` custom property set to `value`; the rest stays as written. */
export function writeTweak(styles: string, name: string, value: string): string {
  const match = ROOT_BLOCK.exec(styles);
  if (match === null) return styles;
  const safe = value.replace(VALUE_BREAKERS, "").trim();
  const block = match[0].replace(DECLARATION, (whole, found: string) =>
    found === name ? `${found}:${safe}` : whole,
  );
  return styles.slice(0, match.index) + block + styles.slice(match.index + match[0].length);
}

const COLOUR = /^(#[0-9a-f]{3,8}|rgba?\(|hsla?\(|oklch\()/i;

export function looksLikeColour(value: string): boolean {
  return COLOUR.test(value);
}
