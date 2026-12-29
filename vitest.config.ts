import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
    environment: "node",
    // next-intl imports "next/server" without an extension; let Vite resolve it.
    server: { deps: { inline: ["next-intl"] } },
  },
});
