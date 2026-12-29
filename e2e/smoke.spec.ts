import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";

const locales = ["en", "zh-CN", "zh-TW", "ja", "ko"] as const;

// The Noto CJK family each locale must name first, and the other regions' it must not name, so Han renders in its own regional forms.
const regionalFamily: Record<string, string | undefined> = {
  "zh-CN": "Noto Sans CJK SC",
  "zh-TW": "Noto Sans CJK TC",
  ja: "Noto Sans CJK JP",
  ko: "Noto Sans CJK KR",
};

function common(locale: string) {
  return JSON.parse(readFileSync(`messages/${locale}/common.json`, "utf8"));
}

// Fails the test on any CSP violation, console error or page error.
function watchForErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => {
      console.error(`CSP violation: ${e.violatedDirective} ${e.blockedURI}`);
    });
  });
});

for (const locale of locales) {
  test(`${locale} renders its own text with no broken characters`, async ({ page }) => {
    const errors = watchForErrors(page);
    await page.goto(`/${locale}`);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    const messages = common(locale);
    await expect(page.locator("footer")).toContainText(messages.footer.pricesNote);
    await page.evaluate(() => document.fonts.ready);

    const text = await page.locator("body").innerText();
    expect(text).not.toContain("\uFFFD");
    const missing = await page.evaluate(missingGlyphs, text);
    expect(missing, "characters drawn as empty boxes (tofu)").toEqual([]);

    const family = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
    const own = regionalFamily[locale];
    if (own) {
      expect(family).toContain(own);
      for (const other of Object.values(regionalFamily)) if (other !== own) expect(family).not.toContain(other);
    }
    await page.waitForLoadState("networkidle");
    expect(errors).toEqual([]);
  });
}

test("the language choice is kept for the next visit", async ({ page, isMobile }) => {
  await page.goto("/en");
  const bar = isMobile ? page.locator('[data-bottom-bar="default"]') : page.locator("header");
  await bar.getByRole("button", { name: /English/ }).click();
  await page.getByRole("link", { name: "日本語" }).click();
  await expect(page).toHaveURL(/\/ja$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  expect((await page.context().cookies()).find((c) => c.name === "NEXT_LOCALE")?.value).toBe("ja");
  await page.goto("/");
  await expect(page).toHaveURL(/\/ja$/);
});

test("language switcher and booking CTA stay within one thumb's reach on phones", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phones only");
  await page.goto("/ko");
  const bar = page.locator('[data-bottom-bar="default"]');
  await expect(bar).toBeVisible();
  const viewport = page.viewportSize();
  for (const control of [bar.getByRole("button"), bar.getByRole("link")]) {
    const box = await control.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeGreaterThan((viewport?.height ?? 0) * 0.75);
  }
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
