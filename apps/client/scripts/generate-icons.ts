import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

// Draws every Khizana icon from one mark: a cabinet with three compartments.
// Run with `bun run icons` after changing the mark or the colors.

const ROOT = join(import.meta.dir, "..");
const ICONS = join(ROOT, "public", "icons");
const SIZE = 512;
const COLORS = {
  tile: "#1f5e5b",
  mark: "#ffffff",
  darkTile: "#7cc4bd",
  darkMark: "#1a1917",
} as const;
const TILE_RADIUS = 112;

const MARK = `<rect x="124" y="124" width="264" height="264" rx="36"/>
    <path d="M256 124v264M256 256h132"/>
    <path d="M220 236v40M312 190h20M312 322h20"/>`;

function svg(body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">\n${body}\n</svg>\n`;
}

function mark(attributes: string): string {
  return `  <g ${attributes} fill="none" stroke-width="32" stroke-linecap="round" stroke-linejoin="round">\n    ${MARK}\n  </g>`;
}

function icon(radius: number): string {
  const tile = `  <rect width="${SIZE}" height="${SIZE}" rx="${radius}" fill="${COLORS.tile}"/>`;
  return svg(`${tile}\n${mark(`stroke="${COLORS.mark}"`)}`);
}

const ADAPTIVE = svg(`  <style>
    .tile { fill: ${COLORS.tile}; }
    .mark { stroke: ${COLORS.mark}; }
    @media (prefers-color-scheme: dark) {
      .tile { fill: ${COLORS.darkTile}; }
      .mark { stroke: ${COLORS.darkMark}; }
    }
  </style>
  <rect class="tile" width="${SIZE}" height="${SIZE}" rx="${TILE_RADIUS}"/>
${mark('class="mark"')}`);

function png(source: string, size: number): Promise<Buffer> {
  return sharp(Buffer.from(source)).resize(size, size).png().toBuffer();
}

const ICO_HEADER_BYTES = 6;
const ICO_ENTRY_BYTES = 16;

/** An .ico holding PNG images (learn.microsoft.com/previous-versions/ms997538). */
function ico(images: readonly { readonly size: number; readonly data: Buffer }[]): Buffer {
  const header = Buffer.alloc(ICO_HEADER_BYTES + ICO_ENTRY_BYTES * images.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  for (const [index, { size, data }] of images.entries()) {
    const entry = ICO_HEADER_BYTES + ICO_ENTRY_BYTES * index;
    header.writeUInt8(size, entry);
    header.writeUInt8(size, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(data.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  }
  return Buffer.concat([header, ...images.map(({ data }) => data)]);
}

const rounded = icon(TILE_RADIUS);
const square = icon(0);
await mkdir(ICONS, { recursive: true });
const write = (name: string, data: string | Buffer) => Bun.write(join(ICONS, name), data);

await write("icon.svg", rounded);
await write("icon-adaptive.svg", ADAPTIVE);
await write("icon-maskable.svg", square);
await write("icon-192.png", await png(rounded, 192));
await write("icon-512.png", await png(rounded, 512));
await write("icon-maskable-512.png", await png(square, 512));
await write("apple-touch-icon.png", await png(square, 180));

const favicons = [16, 32, 48].map(async (size) => ({ size, data: await png(rounded, size) }));
await Bun.write(join(ROOT, "src", "app", "favicon.ico"), ico(await Promise.all(favicons)));
