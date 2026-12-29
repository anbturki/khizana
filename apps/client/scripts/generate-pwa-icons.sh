#!/bin/sh
# Renders the PWA icon PNGs and the browser favicon from the two SVG sources in public/icons
# (needs rsvg-convert and ImageMagick).
set -eu
cd "$(dirname "$0")/../public/icons"
rsvg-convert -w 192 -h 192 icon.svg -o icon-192.png
rsvg-convert -w 512 -h 512 icon.svg -o icon-512.png
rsvg-convert -w 512 -h 512 icon-maskable.svg -o icon-maskable-512.png
rsvg-convert -w 180 -h 180 icon-maskable.svg -o apple-touch-icon.png

favicon_dir="$(mktemp -d)"
for size in 16 32 48; do
  rsvg-convert -w "$size" -h "$size" icon.svg -o "$favicon_dir/$size.png"
done
magick "$favicon_dir/16.png" "$favicon_dir/32.png" "$favicon_dir/48.png" ../../src/app/favicon.ico
rm -r "$favicon_dir"
