import { defineConfig } from "vitest/config";

export default defineConfig({
  // Tests never see this clone's own photos: they pass a manifest where they need one.
  resolve: { tsconfigPaths: true, alias: { "site-photos-manifest": "./src/lib/site-photos/none.json" } },
  test: {
    include: ["src/**/*.test.{ts,tsx}", "scripts/**/*.test.ts"],
    environment: "node",
    // next-intl imports "next/server" without an extension; let Vite resolve it.
    server: { deps: { inline: ["next-intl"] } },
  },
});
