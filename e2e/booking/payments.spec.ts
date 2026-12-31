import { DEFAULT_SETTINGS } from "@gahyki/thehotel";
import type { Page } from "@playwright/test";
import { holdAnyRoom } from "../support/api";
import { bookingsOfHold, succeeded } from "../support/db";
import { watchForErrors } from "../support/errors";
import { text } from "../support/messages";
import { LOCALES } from "../support/plan";
import { expect, test } from "../support/test";
import { chooseMethod, decideAtProvider, expectConfirmation, fillGuest, lane, pay, runIndex } from "./helpers";

const isPlace = (url: URL) => url.pathname === "/api/hotel/bookings";

/** The hold countdown's minutes and seconds, as seconds. */
async function secondsLeft(page: Page): Promise<number> {
  const countdown = page.getByTestId("hold-countdown");
  await expect(countdown).toHaveText(/\b\d+:\d\d\b/);
  const [, minutes, seconds] = /\b(\d+):(\d\d)\b/.exec((await countdown.textContent()) ?? "") ?? [];
  return Number(minutes) * 60 + Number(seconds);
}

for (const locale of LOCALES) {
  test.describe(locale, () => {
    test("force switch: a decline, then success with another method", async ({ page }, testInfo) => {
      const errors = await watchForErrors(page);
      const holdId = await holdAnyRoom(
        page.request,
        lane("decline", runIndex(locale, testInfo)),
        runIndex(locale, testInfo),
        locale,
      );
      await page.goto(`/${locale}/book/${holdId}?mockPayment=decline:insufficient_funds`);
      await fillGuest(page, locale);
      await chooseMethod(page, "card");
      await pay(page, testInfo);

      const declined = page.getByTestId("screen-declined");
      await expect(declined).toContainText(text(locale, "booking", "screens.declined.title"));
      await expect(declined).toContainText(text(locale, "booking", "screens.declineReasons.insufficient_funds"));
      await expect(page.getByTestId("hold-countdown")).toBeVisible();
      // The countdown ends at TheHotel's payBefore: the booking's payment deadline (placed + the one-minute hold +
      // grace) less the stale limit, a minute before the hold the decline's authorize kept (now + grace), and long
      // after the one-minute hold the page opened with.
      const { paymentGraceSeconds: grace, paymentAttemptStaleSeconds: stale } = DEFAULT_SETTINGS;
      const payBefore = async () => {
        const left = await secondsLeft(page);
        expect(left).toBeGreaterThan(60);
        expect(left).toBeLessThanOrEqual(60 + grace - stale);
      };
      await payBefore();
      // The switch applied to one payment only.
      expect(new URL(page.url()).searchParams.get("mockPayment")).toBeNull();

      // A reload opens this booking's payment step where it stands: no form, whose changes the booking would ignore.
      await page.reload();
      expect(new URL(page.url()).searchParams.get("booking")).toBe((await bookingsOfHold(holdId))[0]?.id);
      await expect(page.getByTestId("screen-declined")).toContainText(
        text(locale, "booking", "screens.declineReasons.insufficient_funds"),
      );
      await expect(page.locator("#guest-givenName")).toHaveCount(0);
      await payBefore();

      await chooseMethod(page, "kakao_pay");
      await pay(page, testInfo);
      await decideAtProvider(page, "approve");
      await expectConfirmation(page, locale);

      const [booking, ...more] = await bookingsOfHold(holdId);
      expect(more).toEqual([]);
      expect(booking?.status).toBe("confirmed");
      expect(booking?.payment.declines).toBe(1);
      expect(booking?.payment.method).toBe("kakao_pay");
      expect(booking?.payment.paidAmount).toBe(booking?.quote.total);
      expect(errors).toEqual([]);
    });

    test("a timeout, then Check again confirms exactly once", async ({ page }, testInfo) => {
      // The background resolver may be resending the attempt when Check again arrives: a 409 (still processing) is expected.
      const errors = await watchForErrors(page, { allowNetworkErrors: true });
      const holdId = await holdAnyRoom(
        page.request,
        lane("timeout", runIndex(locale, testInfo)),
        runIndex(locale, testInfo),
        locale,
      );
      await page.goto(`/${locale}/book/${holdId}?mockPayment=timeout`);
      await fillGuest(page, locale);
      await chooseMethod(page, "card");
      await pay(page, testInfo);

      const pending = page.getByTestId("screen-pending");
      await expect(pending).toContainText(text(locale, "booking", "screens.pending.title"));
      await expect(pending).toContainText(text(locale, "booking", "screens.pending.body"));
      // Check again resends the same attempt (same idempotency key); the server may have settled it meanwhile.
      await pending.getByRole("button", { name: text(locale, "booking", "screens.checkAgain") }).click();
      await expectConfirmation(page, locale);

      const bookings = await bookingsOfHold(holdId);
      expect(bookings).toHaveLength(1);
      const [booking] = bookings;
      expect(booking?.status).toBe("confirmed");
      expect(booking && succeeded(booking, "authorize")).toBe(1);
      // The background resolver may have confirmed it and still be capturing when the page heard "confirmed".
      await expect
        .poll(async () => {
          const [now] = await bookingsOfHold(holdId);
          return now && [succeeded(now, "capture"), now.payment.paidAmount];
        })
        .toEqual([1, booking?.quote.total]);
      expect(errors).toEqual([]);
    });

    test("an aborted POST /bookings, then Check again, makes one booking", async ({ page }, testInfo) => {
      const errors = await watchForErrors(page, { allowNetworkErrors: true });
      const holdId = await holdAnyRoom(
        page.request,
        lane("aborted", runIndex(locale, testInfo)),
        runIndex(locale, testInfo),
        locale,
      );
      await page.goto(`/${locale}/book/${holdId}`);
      const changeRoom = page.getByRole("button", { name: text(locale, "booking", "summary.changeRoom") });
      await expect(changeRoom).toBeVisible();
      // The server books and charges, but the answer never reaches the browser.
      await page.route(
        isPlace,
        async (route) => {
          await route.fetch();
          await route.abort("connectionreset");
        },
        { times: 1 },
      );
      await fillGuest(page, locale);
      await chooseMethod(page, "card");
      await pay(page, testInfo);

      const network = page.getByTestId("screen-network");
      await expect(network).toContainText(text(locale, "booking", "screens.network.title"));
      // Giving the hold back now could leave a paid booking behind.
      await expect(changeRoom).toHaveCount(0);
      await network.getByRole("button", { name: text(locale, "booking", "screens.checkAgain") }).click();
      await expectConfirmation(page, locale);

      const bookings = await bookingsOfHold(holdId);
      expect(bookings).toHaveLength(1);
      expect(bookings[0]?.status).toBe("confirmed");
      expect(bookings[0] && succeeded(bookings[0], "authorize")).toBe(1);
      expect(bookings[0]?.payment.paidAmount).toBe(bookings[0]?.quote.total);
      expect(errors).toEqual([]);
    });

    test("a wallet redirect: approved at the provider, back to a confirmation", async ({ page }, testInfo) => {
      const errors = await watchForErrors(page);
      const holdId = await holdAnyRoom(
        page.request,
        lane("walletApprove", runIndex(locale, testInfo)),
        runIndex(locale, testInfo),
        locale,
      );
      await page.goto(`/${locale}/book/${holdId}`);
      await fillGuest(page, locale);
      await chooseMethod(page, "alipay");
      await pay(page, testInfo);
      await decideAtProvider(page, "approve");
      await expectConfirmation(page, locale);
      const [booking] = await bookingsOfHold(holdId);
      expect(booking?.status).toBe("confirmed");
      expect(booking?.payment.method).toBe("alipay");
      expect(errors).toEqual([]);
    });

    test("a wallet redirect: cancelled at the provider, then paid by card", async ({ page }, testInfo) => {
      const errors = await watchForErrors(page);
      const holdId = await holdAnyRoom(
        page.request,
        lane("walletCancel", runIndex(locale, testInfo)),
        runIndex(locale, testInfo),
        locale,
      );
      await page.goto(`/${locale}/book/${holdId}`);
      await fillGuest(page, locale);
      await chooseMethod(page, "kakao_pay");
      await pay(page, testInfo);
      await decideAtProvider(page, "cancel");

      await page.waitForURL(new RegExp(`/${locale}/book/return/[0-9a-f-]{36}$`));
      const declined = page.getByTestId("screen-declined");
      await expect(declined).toContainText(text(locale, "booking", "screens.declineReasons.wallet_cancelled"));
      await chooseMethod(page, "card");
      await pay(page, testInfo);
      await expectConfirmation(page, locale);

      const bookings = await bookingsOfHold(holdId);
      expect(bookings).toHaveLength(1);
      expect(bookings[0]?.payment.declines).toBe(1);
      expect(bookings[0]?.payment.method).toBe("card");
      expect(errors).toEqual([]);
    });
  });
}
