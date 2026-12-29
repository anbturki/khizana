import { join } from "node:path";
import { FRAME_HEADER, framingHeaders, withPreset } from "@anbase/next";
import { HOST_LIMITS } from "@khizana/shared/host";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin();

const nextConfig = {
  reactCompiler: true,
  // The self-hosted image runs the traced server; the Workers build makes its own.
  output: "standalone",
  outputFileTracingRoot: join(import.meta.dirname, "../.."),
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // Next cuts request bodies at 10 MB by default, and the API then waits for the rest.
    proxyClientMaxBodySize: HOST_LIMITS.fileMaxBytes,
  },
  // No page resizes images, so the optimizer and its native library stay out of the image.
  images: { unoptimized: true },
  outputFileTracingExcludes: { "*": ["**/node_modules/**/sharp/**", "**/node_modules/**/@img/**"] },
  rewrites() {
    const apiOrigin = process.env.API_INTERNAL_URL ?? "http://localhost:3961";
    return [
      { source: "/api/:path*", destination: `${apiOrigin}/api/:path*` },
      // Cloudflare's static host serves this page without the extension; the service worker needs it.
      { source: "/offline", destination: "/offline.html" },
      { source: "/mcp", destination: `${apiOrigin}/mcp` },
    ];
  },
} satisfies NextConfig;

// Boards hold markup from people and agents; without this one could point its own frame elsewhere.
const NO_FRAME_ADDRESSES = "frame-src 'none'";

function pageHeaders(ancestors: readonly string[]) {
  return framingHeaders(ancestors).map((header) => {
    if (header.key !== FRAME_HEADER.contentSecurityPolicy) return header;
    return { ...header, value: `${header.value}; ${NO_FRAME_ADDRESSES}` };
  });
}

export default withNextIntl(withPreset(nextConfig, { framing: { headers: pageHeaders } }));

import("@opennextjs/cloudflare").then((m) => m.initOpenNextCloudflareForDev());
