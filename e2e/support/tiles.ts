import type { BrowserContext, Page } from "@playwright/test";
import { mapTiles } from "../../src/lib/map-tiles.ts";

const TILE_ORIGIN = mapTiles().origin;
const tileRequests = new RegExp(`^${TILE_ORIGIN.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/`);
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN89+7dfwAJLwPkBGbzVAAAAABJRU5ErkJggg==",
  "base64",
);
const blank = { status: 200, contentType: "image/png", body: PNG };

/** Every test's context (e2e/support/test.ts): tiles are blank images, so no test reaches the real tile server. */
export async function stubTiles(context: BrowserContext): Promise<void> {
  await context.route(tileRequests, (route) => route.fulfill(blank));
}

/** Answers this page's tiles with a blank image after failing the first `fail` requests; returns the request count. */
export async function serveTiles(page: Page, fail = 0): Promise<() => number> {
  let count = 0;
  await page.route(tileRequests, (route) => {
    count += 1;
    if (count <= fail) return route.abort("failed");
    return route.fulfill(blank);
  });
  return () => count;
}

/** As on a network that cannot reach the tile server. */
export async function blockTiles(page: Page): Promise<void> {
  await page.route(tileRequests, (route) => route.abort("blockedbyclient"));
}

export function isTileError(message: string): boolean {
  return /ERR_BLOCKED_BY_CLIENT|Failed to load resource/.test(message);
}
