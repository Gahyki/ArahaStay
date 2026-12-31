import { text } from "../support/messages";
import { type Locale, plan } from "../support/plan";
import { noDbBaseURL } from "../support/servers";
import { expect, test } from "../support/test";

// This server's database is out of reach: a page that reads it shows the site's own error page ([locale]/error.tsx),
// in the page's language and between the site's header and footer, not Next's English one.
test.use({ baseURL: noDbBaseURL });

const stay = plan.open[0];
const PAGES: [Locale, string][] = [
  ["ja", "/ja/search"],
  ["en", "/en/stays/araha-stay"],
  ["zh-TW", `/zh-TW/stays/araha-stay?checkIn=${stay?.checkIn}&checkOut=${stay?.checkOut}&guests=4`],
  ["ko", "/ko/book/00000000-0000-4000-8000-000000000000"],
];

for (const [locale, path] of PAGES) {
  test(`${path} shows the error page in its language`, async ({ page }) => {
    await page.goto(path);
    const error = page.locator("[data-page-error]");
    await expect(error.getByRole("heading", { level: 1 })).toHaveText(text(locale, "common", "error.title"));
    await expect(error).toContainText(text(locale, "common", "error.body"));
    await expect(error.getByRole("button", { name: text(locale, "common", "error.retry") })).toBeVisible();
    await expect(error.getByRole("link", { name: text(locale, "common", "notFound.back") })).toHaveAttribute(
      "href",
      `/${locale}`,
    );
    await expect(page.getByRole("banner")).toBeVisible();
    await expect(page.getByRole("contentinfo")).toBeAttached();
  });
}
