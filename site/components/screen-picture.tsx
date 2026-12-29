import { basePath } from "@/lib/shared";
import styles from "./screen-picture.module.css";

export const SCREEN_FILES = ["home", "pages", "work", "gym", "practice", "agents"] as const;
export type ScreenFile = (typeof SCREEN_FILES)[number];

const SIZES = {
  wide: { width: 1600, height: 1000 },
  phone: { width: 780, height: 1560 },
} as const;

const THEMES = ["light", "dark"] as const;

type ScreenPictureProps = {
  file: ScreenFile;
  alt: string;
  /** Show the phone screen where the page itself is as narrow as a phone. */
  phoneOnNarrow?: boolean;
};

/** One of the app's own screens, in the theme the page is in. */
export function ScreenPicture({ file, alt, phoneOnNarrow = false }: ScreenPictureProps) {
  const wide = (theme: string) => `${basePath}/screens/${file}-wide-${theme}.webp`;
  const phone = (theme: string) => `${basePath}/screens/${file}-phone-${theme}.webp`;
  const size = phoneOnNarrow ? SIZES.phone : SIZES.wide;

  return THEMES.map((theme) => (
    <picture key={theme} className={styles.picture} data-theme={theme}>
      <source media="(width >= 44rem)" srcSet={wide(theme)} {...SIZES.wide} />
      <img
        src={phoneOnNarrow ? phone(theme) : wide(theme)}
        alt={alt}
        loading="lazy"
        decoding="async"
        {...size}
      />
    </picture>
  ));
}
