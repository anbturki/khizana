import { CANVAS_CONTENT_VERSION, type CanvasContent } from "@khizana/shared/host";

const BOARD_GAP = 120;

export const FRAMES = {
  desktop: { w: 1440, h: 900 },
  mobile: { w: 390, h: 844 },
  poster: { w: 800, h: 1100 },
  diagram: { w: 960, h: 640 },
} as const;

export const SANS = `-apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, "Helvetica Neue", Arial, sans-serif`;
export const SERIF = `"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif`;
export const MONO = `ui-monospace, "SF Mono", Menlo, Consolas, monospace`;

// Board documents start from browser defaults, so every page gets the same reset first.
const RESET = `*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;height:100%}
body{-webkit-font-smoothing:antialiased;font-family:${SANS}}
h1,h2,h3,h4,p,ul,ol,figure{margin:0}
ul,ol{padding:0;list-style:none}`;

export interface BoardSpec {
  readonly id: string;
  readonly title: string;
  readonly w: number;
  readonly h: number;
  readonly html: string;
}

/** Boards side by side in the order given, all sharing the page stylesheet. */
export function boardsInRow(styles: string, specs: readonly BoardSpec[]): CanvasContent {
  let x = 0;
  const boards = specs.map((spec) => {
    const placed = { ...spec, x, y: 0 };
    x += spec.w + BOARD_GAP;
    return placed;
  });
  return { v: CANVAS_CONTENT_VERSION, styles: `${RESET}\n${styles}`, boards };
}
