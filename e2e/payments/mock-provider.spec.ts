import { readFileSync } from "node:fs";
import type { Locale } from "@gahyki/thehotel";
import type { PaymentMethod } from "@gahyki/thehotel/payments";
import type { Page } from "@playwright/test";
import { mockStrings } from "../../src/payments/mock-provider/strings";
import { providers } from "../../src/payments/router";
import { actionLink, holdRoom, payAgain, placeBooking } from "../support/api";
import { watchForErrors } from "../support/errors";
import { waitForEmail } from "../support/mail";
import { openStay, SLUGS } from "../support/plan";
import { expect, test } from "../support/test";

// The stand-in provider page in each language: Cancel, then Approve on a second attempt, and the confirmation
// email in the booking's language. The site's return page is the booking flow's; here the test plays its part
// (forward the provider's query to POST /bookings/:id/payment), so this spec depends only on that contract.

// One open night per project; each case books its own room type, so the cases run in parallel.
const CASES: Array<[Locale, PaymentMethod, { slug: string; offer: number }]> = [
  ["en", "card", { slug: SLUGS.miyakojima, offer: 0 }],
  ["zh-CN", "alipay", { slug: SLUGS.miyakojima, offer: 1 }],
  ["zh-TW", "wechat_pay", { slug: SLUGS.miyakojima, offer: 2 }],
  ["ja", "card", { slug: SLUGS.arahaBeach, offer: 0 }],
  ["ko", "kakao_pay", { slug: SLUGS.arahaBeach, offer: 1 }],
];

const subject = (locale: Locale) =>
  JSON.parse(readFileSync(`messages/${locale}/email.json`, "utf8")).confirmation.subject as string;

/** Catches the provider's redirect back to the site and hands over its query, as the return page receives it. */
async function decide(page: Page, isMobile: boolean, label: string): Promise<Record<string, string>> {
  let returned: URL | undefined;
  await page.route("**/book/return/**", async (route) => {
    returned = new URL(route.request().url());
    await route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>back</title>" });
  });
  const scope = isMobile ? page.locator('[data-bottom-bar="page"]') : page.locator("main");
  const button = scope.getByRole("button", { name: label, exact: true });
  await expect(button).toBeVisible();
  if (isMobile) {
    const box = await button.boundingBox();
    const height = page.viewportSize()?.height ?? 0;
    expect(box?.height).toBeGreaterThanOrEqual(44);
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeGreaterThan(height * 0.75);
  }
  await button.click();
  await expect.poll(() => returned?.pathname).toMatch(/\/book\/return\//);
  await page.unroute("**/book/return/**");
  return Object.fromEntries((returned as URL).searchParams);
}

for (const [locale, method, room] of CASES) {
  test(`${locale}: the ${method} page cancels and approves; the confirmation email is in ${locale}`, async ({
    page,
    request,
    isMobile,
    baseURL,
  }, testInfo) => {
    const errors = await watchForErrors(page);
    // Provider links carry no locale; the guest's language cookie, set by the booking page they came from, picks it.
    await page.context().addCookies([{ name: "NEXT_LOCALE", value: locale, url: baseURL ?? "" }]);
    const t = mockStrings[locale];
    const force = method === "card" ? ("action" as const) : undefined;
    const { holdId } = await holdRoom(request, { ...room, stay: openStay("payments", 0, testInfo) });
    const first = await placeBooking(request, { holdId, locale, method, force });
    expect(first.outcome).toBe("action_required");
    const bookingId = first.booking.id;

    await page.goto(actionLink(first));
    await expect(page).toHaveURL(new RegExp(`/${locale}/mock-pay/${method}\\?`));
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(t.title[method]);
    await expect(page.getByText(t.testMode)).toBeVisible();
    await expect(page.getByText(t.prompt[method])).toBeVisible();
    const cancelled = await payAgain(request, {
      bookingId,
      locale,
      providerReturn: await decide(page, isMobile, t.cancel),
    });
    expect(cancelled).toMatchObject({
      outcome: "declined",
      declineCode: method === "card" ? "authentication_required" : "wallet_cancelled",
    });

    const second = await payAgain(request, { bookingId, locale, payment: { method }, force });
    await page.goto(actionLink(second));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(t.title[method]);
    const approved = await payAgain(request, {
      bookingId,
      locale,
      providerReturn: await decide(page, isMobile, t.approve),
    });
    expect(approved.outcome).toBe("confirmed");

    const email = await waitForEmail({ bookingId, kind: "booking_confirmation" });
    expect(email.locale).toBe(locale);
    expect(email.subject).toBe(subject(locale).replace("{reference}", approved.booking.reference));
    expect(email.html).toContain(`<html lang="${locale}">`);
    expect(errors).toEqual([]);
  });
}

test("an altered provider link is refused with the 404 page", async ({ page, request }, testInfo) => {
  const stay = openStay("payments", 0, testInfo);
  const { holdId } = await holdRoom(request, { slug: SLUGS.arahaBeach, offer: 2, stay });
  const link = actionLink(await placeBooking(request, { holdId, locale: "en", method: "alipay" }));
  const altered = link.replace(/amount=\d+/, "amount=1");
  const response = await page.goto(altered);
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Page not found");
});

test("a browser without the hold gets no provider page, and a return it makes up cancels nothing", async ({
  request,
  playwright,
  baseURL,
}, testInfo) => {
  const stay = openStay("payments", 0, testInfo);
  const { holdId } = await holdRoom(request, { slug: SLUGS.americanVillage, stay });
  const open = await placeBooking(request, { holdId, locale: "en", method: "kakao_pay" });
  const bookingId = open.booking.id;
  const session = new URL(actionLink(open), "http://site.invalid").searchParams.get("session") ?? "";
  // Kakao Pay's Cancel return, as anyone who knows the booking could build it without the site's secret.
  const kept = process.env.HOTEL_CLIENT_KEY_SECRET;
  process.env.HOTEL_CLIENT_KEY_SECRET = "a-guess-at-the-site-secret-000000000000";
  const madeUp = providers.kakao_pay.returnQuery(session, open.booking.quote.totalYen, "cancel");
  if (kept === undefined) delete process.env.HOTEL_CLIENT_KEY_SECRET;
  else process.env.HOTEL_CLIENT_KEY_SECRET = kept;

  const stranger = await playwright.request.newContext({ baseURL });
  try {
    for (const providerReturn of [{ x: "1" }, madeUp]) {
      const answer = await stranger.post(`/api/hotel/bookings/${bookingId}/payment?locale=en`, {
        data: { providerReturn },
      });
      expect(answer.status()).toBe(200);
      const { data } = await answer.json();
      expect(data.outcome).toBe("action_required");
      expect(data).not.toHaveProperty("action");
    }
  } finally {
    await stranger.dispose();
  }
  const own = await payAgain(request, { bookingId, locale: "en" });
  expect(actionLink(own)).toBe(actionLink(open));
  expect(own.booking.payment.declines).toBe(0);
});
