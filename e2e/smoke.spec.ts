import { PAGE_COLORS } from "../src/app/page-colors";
import { own } from "./photos/support";
import { watchForErrors } from "./support/errors";
import { NARROW_PHONE } from "./support/layout";
import { messages } from "./support/messages";
import { BUILDING, LOCALES, openStay } from "./support/plan";
import { expect, test } from "./support/test";

// The Noto CJK family each locale must name first, and the other regions' it must not name, so Han renders in its own regional forms.
const regionalFamily: Record<string, string | undefined> = {
  "zh-CN": "Noto Sans CJK SC",
  "zh-TW": "Noto Sans CJK TC",
  ja: "Noto Sans CJK JP",
  ko: "Noto Sans CJK KR",
};

// Headings: each CJK language's own system serif, then its sans; never the Latin display face, whose digits sat
// unevenly by 年 and 月, nor a generic serif that ends in SimSun, PMingLiU or Batang.
const regionalSerif: Record<string, string | undefined> = {
  "zh-CN": "Noto Serif CJK SC",
  "zh-TW": "Noto Serif CJK TC",
  ja: "Noto Serif CJK JP",
  ko: "Noto Serif CJK KR",
};

for (const locale of LOCALES) {
  // The home page, then the building's page with and without dates, whose names and descriptions come from the
  // database.
  test(`${locale} renders its own text with no broken characters`, async ({ page }, testInfo) => {
    const errors = await watchForErrors(page);
    const stay = openStay("stays", 2, testInfo);
    const dates = `checkIn=${stay.checkIn}&checkOut=${stay.checkOut}`;
    for (const path of [`/${locale}`, `/${locale}/stays/${BUILDING}?${dates}`, `/${locale}/stays/${BUILDING}`]) {
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page.locator("footer")).toContainText(messages(locale, "common").footer.pricesNote);
      await page.evaluate(() => document.fonts.ready);

      const text = await page.locator("body").innerText();
      expect(text, path).not.toContain("\uFFFD");
      const missing = await page.evaluate(missingGlyphs, text);
      expect(missing, `characters drawn as empty boxes (tofu) on ${path}`).toEqual([]);

      const family = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
      const regional = regionalFamily[locale];
      if (regional) {
        expect(family).toContain(regional);
        for (const other of Object.values(regionalFamily)) if (other !== regional) expect(family).not.toContain(other);
      }
      const heading = await page.locator("h1").evaluate((h1) => getComputedStyle(h1).fontFamily);
      const serif = regionalSerif[locale];
      if (serif && regional) {
        expect(heading.indexOf(serif), path).toBeGreaterThanOrEqual(0);
        expect(heading.indexOf(regional), path).toBeGreaterThan(heading.indexOf(serif));
        expect(heading, path).not.toMatch(/displayFace|Cormorant|SimSun|PMingLiU|Batang|(^|,)\s*serif\s*(,|$)/i);
        for (const other of Object.values(regionalSerif)) if (other !== serif) expect(heading).not.toContain(other);
      } else expect(heading, path).toMatch(/displayFace/i);
      await page.waitForLoadState("networkidle");
    }
    expect(errors).toEqual([]);
  });
}

// The owner's warm white (globals.css sand-50), in the browser's own bar as well.
test("the page and the browser's theme color are the warm white", async ({ page }) => {
  await page.goto("/ja");
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", PAGE_COLORS.background);
  const rgb = PAGE_COLORS.background.match(/[0-9a-f]{2}/g)?.map((hex) => Number.parseInt(hex, 16));
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)).toBe(
    `rgb(${rgb?.join(", ")})`,
  );
});

// Korean is neither the default nor the browser's language, so only the saved choice leads back to it.
test("the language choice is kept for the next visit", async ({ page, isMobile }) => {
  await page.goto("/en");
  const bar = isMobile ? page.locator('[data-bottom-bar="default"]') : page.locator("header");
  await bar.getByRole("button", { name: /English/ }).click();
  await page.getByRole("link", { name: "한국어" }).click();
  await expect(page).toHaveURL(/\/ko$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");
  expect((await page.context().cookies()).find((c) => c.name === "NEXT_LOCALE")?.value).toBe("ko");
  await page.goto("/");
  await expect(page).toHaveURL(/\/ko$/);
});

// The header has the logo and, on wider screens, the language switcher; phones have the switcher alone in the bar.
test("the header and the phone bar hold the language switcher and no booking link", async ({ page, isMobile }) => {
  await page.goto("/ja");
  const header = page.getByRole("banner");
  const bar = page.locator('[data-bottom-bar="default"]');
  await expect(header.getByRole("link")).toHaveCount(1);
  // The owner's logo is named by its alt text; the site's own mark by its words, the brand.
  await expect(header.getByRole("link")).toHaveAccessibleName(
    own?.logo?.wordmark.alt.ja ?? messages("ja", "common").brand,
  );
  await expect(header.getByRole("button")).toHaveCount(isMobile ? 0 : 1);
  if (isMobile) {
    await expect(bar.getByRole("button")).toHaveCount(1);
    await expect(bar.getByRole("link")).toHaveCount(0);
  } else {
    await expect(bar).toBeHidden();
  }
});

// Alone in the bar, the switcher sits in its middle and keeps its language's name, on the narrowest phone too.
test("the language switcher stays within one thumb's reach on phones", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phones only");
  await page.goto("/ko");
  const bar = page.getByRole("region", { name: messages("ko", "common").language.label, exact: true });
  await expect(bar).toHaveAttribute("data-bottom-bar", "default");
  await expect(bar).toBeVisible();
  const viewport = page.viewportSize();
  const box = await bar.getByRole("button").boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(44);
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeGreaterThan((viewport?.height ?? 0) * 0.75);
  expect(Math.abs((box?.x ?? 0) + (box?.width ?? 0) / 2 - (viewport?.width ?? 0) / 2)).toBeLessThan(2);
  await page.setViewportSize({ ...NARROW_PHONE });
  const name = bar.locator("[popovertarget] span[lang]");
  await expect(name).toHaveText("한국어");
  expect((await name.boundingBox())?.width).toBeGreaterThan(16);
});

// Runs in the page: each CJK character drawn on a canvas, compared with a character no font has.
function missingGlyphs(text: string): string[] {
  const chars = [...new Set(text.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\uff00-\uffef]/g) ?? [])];
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 40;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return chars;
  ctx.font = `32px ${getComputedStyle(document.body).fontFamily}`;
  const draw = (c: string) => {
    ctx.clearRect(0, 0, 40, 40);
    ctx.fillText(c, 4, 32);
    return ctx.getImageData(0, 0, 40, 40).data.join(",");
  };
  const tofu = draw("\u{10fffd}");
  return chars.filter((c) => draw(c) === tofu);
}
