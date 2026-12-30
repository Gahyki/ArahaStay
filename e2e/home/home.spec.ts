import { localize } from "@gahyki/thehotel/client";
import type { Locator, Page } from "@playwright/test";
import { apiDetail, apiProperties, apiReviews } from "../search/support";
import { watchForErrors } from "../support/errors";
import { text } from "../support/messages";
import { LOCALES } from "../support/plan";
import { expect, test } from "../support/test";
import { blockTiles, isTileError, serveTiles } from "../support/tiles";

async function foldOf(page: Page, isMobile: boolean): Promise<number> {
  const viewport = page.viewportSize();
  if (!viewport) throw new Error("no viewport");
  if (!isMobile) return viewport.height;
  // The phone bottom bar covers the bottom of the screen.
  const bar = await page.locator('[data-bottom-bar="default"]').boundingBox();
  return bar?.y ?? viewport.height;
}

async function expectUncovered(control: Locator) {
  const covered = await control.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return !(hit && (hit === element || element.contains(hit)));
  });
  expect(covered).toBe(false);
}

for (const locale of LOCALES) {
  test.describe(locale, () => {
    test("the hero date picker and the CTA are above the fold, with no CSP violation", async ({ page, isMobile }) => {
      const errors = await watchForErrors(page);
      await serveTiles(page);
      await page.goto(`/${locale}`);
      const dates = page.locator("#hero-search-dates");
      const cta = page.getByRole("button", { name: text(locale, "home", "hero.checkAvailability"), exact: true });
      const fold = await foldOf(page, isMobile);
      for (const control of [dates, cta]) {
        await expect(control).toBeVisible();
        const box = await control.boundingBox();
        expect(box?.y).toBeGreaterThanOrEqual(0);
        expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(fold);
        expect(box?.height).toBeGreaterThanOrEqual(44);
        await expectUncovered(control);
      }
      await expect(dates).toContainText(text(locale, "search", "form.checkIn"));
      await page.waitForLoadState("networkidle");
      expect(errors).toEqual([]);
    });

    test("social proof comes from the seeded reviews and says they are samples", async ({ page, request }) => {
      const { properties, rating } = await apiProperties(request);
      expect(rating?.includesSamples).toBe(true);
      const reviews = (await Promise.all(properties.map((property) => apiReviews(request, property.slug)))).flat();
      const readable = new Set(
        reviews.map((review) =>
          review.locale === locale ? review.body : review.bodyTranslations && localize(review.bodyTranslations, locale),
        ),
      );
      await page.goto(`/${locale}`);
      const proof = page.locator("[data-social-proof]");
      const badge = proof.locator("[data-rating-kind]").first();
      await expect(badge).toHaveAttribute("data-rating-kind", "sample");
      await expect(badge).toContainText(rating?.average.toFixed(1) ?? "missing");
      await expect(badge).toContainText(text(locale, "search", "rating.sample", { count: rating?.count ?? 0 }));
      await expect(badge).not.toContainText(text(locale, "search", "rating.verified", { count: rating?.count ?? 0 }));

      const quotes = proof.locator("blockquote");
      await expect(quotes).toHaveCount(3);
      for (const quote of await quotes.all()) {
        // A short quote is the review's first whole sentences.
        const shown = await quote.innerText();
        expect([...readable].some((review) => review?.startsWith(shown) && /[.!?。！？]$/.test(shown))).toBe(true);
        await expect(quote).toHaveAttribute("lang", locale);
      }
      await expect(proof.getByText(text(locale, "search", "reviews.sampleBadge"), { exact: true })).toHaveCount(3);
    });

    test("the place list stays visible when map tiles are blocked", async ({ page, request }) => {
      const [first] = (await apiProperties(request)).properties;
      const [place] = (await apiDetail(request, first?.slug ?? "")).nearby;
      const errors = await watchForErrors(page);
      await blockTiles(page);
      await page.goto(`/${locale}`);
      const panel = page.locator('[role="tabpanel"]:not([hidden])');
      const places = panel.locator("[data-places]");
      await places.scrollIntoViewIfNeeded();
      await expect(places).toBeVisible();
      await expect(places.locator("li").first()).toBeVisible();
      await expect(places.locator("li").first()).toContainText(
        localize(place?.name ?? { en: "", ja: "", zhCN: "", zhTW: "", ko: "" }, locale),
      );
      await expect(places.locator("li").first()).toContainText(
        text(locale, "search", place?.mode === "drive" ? "location.drive" : "location.walk", {
          minutes: place?.minutes ?? 0,
        }),
      );
      await expect(panel.locator("[data-map-state]")).toHaveAttribute("data-map-state", "failed");
      await expect(panel.getByText(text(locale, "search", "location.tilesFailed"))).toBeVisible();
      await expect(places).toBeVisible();
      expect(errors.filter((error) => !isTileError(error))).toEqual([]);
    });
  });
}

test("Leaflet loads only when the map comes into view, then shows tiles and numbered places", async ({ page }) => {
  const errors = await watchForErrors(page);
  const tiles = await serveTiles(page);
  await page.goto("/en");
  await page.waitForLoadState("networkidle");
  const map = page.locator('[role="tabpanel"]:not([hidden]) [data-map-state]');
  await expect(map).toHaveAttribute("data-map-state", "waiting");
  expect(tiles()).toBe(0);
  expect(await page.evaluate(() => document.querySelector(".leaflet-container"))).toBeNull();

  await map.scrollIntoViewIfNeeded();
  await expect(map).toHaveAttribute("data-map-state", "ready");
  await expect(map.locator(".leaflet-marker-icon")).not.toHaveCount(0);
  await expect(map.locator(".leaflet-control-attribution")).toContainText("OpenStreetMap");
  await expect.poll(tiles).toBeGreaterThan(0);
  await page.waitForLoadState("networkidle");
  expect(errors).toEqual([]);
});

test("one tile that fails to load does not mark the map as failed", async ({ page }) => {
  await page.addInitScript(() => {
    const counted = window as unknown as { tileErrors: number };
    counted.tileErrors = 0;
    document.addEventListener(
      "error",
      (e) => (e.target as Element).matches?.(".leaflet-tile") && counted.tileErrors++,
      true,
    );
  });
  const tiles = await serveTiles(page, 1);
  await page.goto("/en");
  const map = page.locator('[role="tabpanel"]:not([hidden]) [data-map-state]');
  await map.scrollIntoViewIfNeeded();
  await expect.poll(tiles).toBeGreaterThan(1);
  await expect.poll(() => page.evaluate(() => (window as unknown as { tileErrors: number }).tileErrors)).toBe(1);
  await expect
    .poll(() =>
      map.evaluate((el) => [...el.querySelectorAll<HTMLImageElement>("img.leaflet-tile")].every((i) => i.complete)),
    )
    .toBe(true);
  // Let React apply whatever the tile events set.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0))));
  await expect(map.locator(".leaflet-tile-loaded")).not.toHaveCount(0);
  await expect(map).toHaveAttribute("data-map-state", "ready");
  await expect(page.getByText(text("en", "search", "location.tilesFailed"))).toHaveCount(0);
});

test("the location tabs switch apartments, each with its own place list", async ({ page }) => {
  await serveTiles(page);
  await page.goto("/en");
  const tabs = page.getByRole("tablist", { name: text("en", "home", "location.tabsLabel") }).getByRole("tab");
  await expect(tabs).toHaveCount(3);
  const before = await page.locator('[role="tabpanel"]:not([hidden]) [data-places]').innerText();
  await tabs.nth(2).click();
  await expect(tabs.nth(2)).toHaveAttribute("aria-selected", "true");
  const after = page.locator('[role="tabpanel"]:not([hidden]) [data-places]');
  await expect(after).toBeVisible();
  expect(await after.innerText()).not.toBe(before);
  await tabs.nth(2).press("ArrowLeft");
  await expect(tabs.nth(1)).toBeFocused();
  await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
});
