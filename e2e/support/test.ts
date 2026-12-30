import { test as base } from "@playwright/test";
import { stubTiles } from "./tiles";

export { expect } from "@playwright/test";

// Playwright's test with blank map tiles in every context; a spec's own page.route for tiles takes precedence.
export const test = base.extend<{ tiles: undefined }>({
  tiles: [
    async ({ context }, use) => {
      await stubTiles(context);
      await use(undefined);
    },
    { auto: true },
  ],
});
