import type { MetadataRoute } from "next";
import { PWA } from "@/lib/pwa";

const MANIFEST_CONTENT_TYPE = "application/manifest+json";

const manifest = {
  id: "/",
  name: PWA.name,
  short_name: PWA.name,
  description: PWA.description,
  start_url: "/",
  scope: "/",
  display: "standalone",
  background_color: PWA.lightColor,
  theme_color: PWA.lightColor,
  icons: [
    { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    {
      src: "/icons/icon-maskable-512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "maskable",
    },
  ],
} satisfies MetadataRoute.Manifest;

// A route handler rather than app/manifest.ts: that file adds its own <link rel="manifest"> without
// credentials, and behind an authenticating proxy the browser must send its cookie to fetch the manifest.
export function GET() {
  return new Response(JSON.stringify(manifest), {
    headers: { "content-type": MANIFEST_CONTENT_TYPE },
  });
}
