import { existsSync } from "node:fs";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { routing } from "./src/i18n/routing";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

// The property's own photos (git-ignored; `npm run photos:import`) when this clone has them, else the placeholders.
const ownPhotos = "./public/photos/site/manifest.json";
const sitePhotosManifest = existsSync(ownPhotos) ? ownPhotos : "./src/lib/site-photos/none.json";

// A path with a dot skips the proxy (photos, icons). A missing one outside every locale would match [locale], whose
// layout's notFound() sends an empty page the browser fills only with JavaScript. After the files in public/, send it
// to the root, which no route matches, so app/not-found.tsx answers: static HTML in Japanese, status 404.
const notALocale = `(?!(?:api|_next|_vercel|${routing.locales.join("|")})(?:/|$))[^/]+`;

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // `next dev` would otherwise write an AGENTS.md into every checkout.
  agentRules: false,
  experimental: { agentUpgrade: false },
  turbopack: { resolveAlias: { "site-photos-manifest": sitePhotosManifest } },
  // Pages get the manifest from the bundle and the photos from public/, so no function needs to carry them.
  outputFileTracingExcludes: { "/*": ["./public/photos/site/**"] },
  images: {
    formats: ["image/avif", "image/webp"],
    qualities: [75],
  },
  async rewrites() {
    return { afterFiles: [{ source: `/:first(${notALocale})/:rest*`, destination: "/" }] };
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default createNextIntlPlugin()(nextConfig);
