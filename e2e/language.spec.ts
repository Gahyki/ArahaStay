import type { APIRequestContext, PlaywrightWorkerArgs } from "@playwright/test";
import { errorMessage } from "../src/i18n/hotel";
import { messages, text } from "./support/messages";
import { BUILDING, type Locale, openStay, plan } from "./support/plan";
import { expect, test } from "./support/test";

// Japanese is the default. A first visit (no NEXT_LOCALE cookie) follows Accept-Language to a language the site has.
const firstVisits: [string | null, Locale][] = [
  [null, "ja"],
  ["fr-FR,fr;q=0.9", "ja"],
  ["ko-KR,ko;q=0.9", "ko"],
  ["zh-TW", "zh-TW"],
  ["zh-HK", "zh-TW"],
  ["zh-CN", "zh-CN"],
  ["en-US,en;q=0.9", "en"],
];

/** A client with no cookies and no Accept-Language but the one given, as on a first visit. */
async function withClient(
  playwright: PlaywrightWorkerArgs["playwright"],
  options: { baseURL: string | undefined; acceptLanguage: string | null },
  run: (client: APIRequestContext) => Promise<void>,
): Promise<void> {
  const extraHTTPHeaders: Record<string, string> = options.acceptLanguage
    ? { "accept-language": options.acceptLanguage }
    : {};
  const client = await playwright.request.newContext({ baseURL: options.baseURL, extraHTTPHeaders });
  try {
    await run(client);
  } finally {
    await client.dispose();
  }
}

for (const [acceptLanguage, locale] of firstVisits) {
  test(`a first visit with Accept-Language ${acceptLanguage ?? "(none)"} opens /${locale}`, async ({
    playwright,
    baseURL,
  }) => {
    const paths: [string, string][] = [
      ["/", `/${locale}`],
      ["/search?guests=2", `/${locale}/search?guests=2`],
    ];
    await withClient(playwright, { baseURL, acceptLanguage }, async (client) => {
      for (const [path, target] of paths) {
        const response = await client.get(path, { maxRedirects: 0 });
        expect(response.status(), path).toBe(307);
        const location = new URL(response.headers().location ?? "", baseURL);
        expect(`${location.pathname}${location.search}`).toBe(target);
      }
    });
  });
}

test.describe("a browser in French, which the site does not have", () => {
  test.use({ locale: "fr-FR" });

  test("opens the site in Japanese", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/ja$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  });
});

test.describe("a browser in Hong Kong Chinese", () => {
  test.use({ locale: "zh-HK" });

  test("opens the site in Traditional Chinese", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/zh-TW$/);
  });
});

test.describe("a browser in Korean", () => {
  test.use({ locale: "ko-KR" });

  test("opens the site in Korean, unless the switcher saved another language", async ({ page, context, baseURL }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/ko$/);
    await context.addCookies([{ name: "NEXT_LOCALE", value: "en", url: baseURL ?? "" }]);
    await page.goto("/");
    await expect(page).toHaveURL(/\/en$/);
  });

  test("keeps the language of the last page opened, also one a link led to", async ({ page }) => {
    await page.goto("/ja/credits");
    await page.goto("/");
    await expect(page).toHaveURL(/\/ja$/);
  });
});

test("the booking API answers in Japanese unless the request names another language", async ({
  playwright,
  baseURL,
}) => {
  const hold = "/api/hotel/holds/0b5c6a1e-3f7d-4c2a-9e1b-2d4f6a8c0e12";
  const cases: [string | null, string, Locale][] = [
    [null, "", "ja"],
    ["fr", "", "ja"],
    ["ko", "", "ko"],
    ["ko", "?locale=en", "en"],
  ];
  for (const [acceptLanguage, query, locale] of cases) {
    await withClient(playwright, { baseURL, acceptLanguage }, async (client) => {
      const response = await client.get(`${hold}${query}`);
      expect(response.status()).toBe(404);
      expect((await response.json()).error).toMatchObject({
        code: "HOLD_NOT_FOUND",
        message: errorMessage("HOLD_NOT_FOUND", locale),
      });
    });
  }
  // A body reaches TheHotel too: it reads the made-up rate plan, so the answer is not a refused body.
  await withClient(playwright, { baseURL, acceptLanguage: null }, async (client) => {
    const stay = plan.open[0];
    const response = await client.post("/api/hotel/holds", {
      data: { ratePlanId: "0b5c6a1e-3f7d-4c2a-9e1b-2d4f6a8c0e12", ...stay, adults: 2, children: 0, rooms: 1 },
    });
    expect((await response.json()).error).toMatchObject({
      code: "RATE_PLAN_NOT_FOUND",
      message: errorMessage("RATE_PLAN_NOT_FOUND", "ja"),
    });
  });
});

test("a missing file outside every locale gets the not-found page in Japanese, in the server's HTML", async ({
  page,
  request,
}) => {
  const title = messages("ja", "common").notFound.title;
  for (const path of ["/no-such-file.txt", "/no-such-folder/file.txt"]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(404);
    const html = await response.text();
    expect(html, path).toMatch(/^<!DOCTYPE html><html lang="ja">/);
    expect(html, path).toContain(`<h1>${title}</h1>`);
  }
  // Files in public/ are still served as they are.
  expect((await request.get("/photos/ATTRIBUTION.md")).status()).toBe(200);
  const response = await page.goto("/no-such-file.txt");
  expect(response?.status()).toBe(404);
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
});

test("switching language keeps the stay: the same dates, guests and prices, now in Korean", async ({
  page,
  isMobile,
}, testInfo) => {
  const stay = openStay("stays", 0, testInfo);
  const query = `checkIn=${stay.checkIn}&checkOut=${stay.checkOut}&guests=4&rooms=1`;
  await page.goto(`/en/stays/${BUILDING}?${query}`);
  const totals = () => page.locator("[data-total]").evaluateAll((all) => all.map((one) => one.dataset.total));
  const before = await totals();
  expect(before.length).toBeGreaterThan(0);

  const switcher = isMobile ? page.locator('[data-bottom-bar="page"]') : page.locator("header");
  await switcher.getByRole("button", { name: /English/ }).click();
  await page.getByRole("link", { name: "한국어" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");
  expect(`${new URL(page.url()).pathname}?${new URL(page.url()).searchParams}`).toBe(`/ko/stays/${BUILDING}?${query}`);
  await expect(page.locator("[data-stay-summary]")).toContainText(
    text("ko", "booking", "summary.guests", { count: 4 }),
  );
  expect(await totals()).toEqual(before);
});
