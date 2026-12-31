import type { Page } from "@playwright/test";
import type { MockMethod } from "../../src/payments/methods";
import { holdAnyRoom } from "../support/api";
import { bookingsOfHold, cancelBookingsOf, succeeded } from "../support/db";
import { watchForErrors } from "../support/errors";
import { text } from "../support/messages";
import { type Locale, openStay } from "../support/plan";
import { expect, test } from "../support/test";
import { chooseMethod, decideAtProvider, expectConfirmation, fillGuest, pay } from "./helpers";

// Every method with each forced outcome (?mockPayment=, MOCK_PAYMENT_CONTROLS=1 on the E2E server), each in a
// guest's language. One night per method; each outcome takes another room type that night.
const METHODS: [MockMethod, Locale][] = [
  ["card", "en"],
  ["alipay", "zh-CN"],
  ["wechat_pay", "zh-TW"],
  ["kakao_pay", "ko"],
];
const OUTCOMES = ["success", "decline", "timeout"] as const;

/** Wallets open their own page to approve: after a timeout's Check again, and for a forced decline, which comes there. */
async function finishAt(page: Page, method: MockMethod): Promise<void> {
  if (method === "card") return;
  if (method === "wechat_pay") {
    const qr = page.getByTestId("screen-qr");
    // Check again may first hear "still processing" while the background resolver resends the attempt.
    await expect(qr.getByRole("img")).toBeVisible({ timeout: 20_000 });
    await qr.locator("a[href]").click();
  }
  await decideAtProvider(page, "approve");
}

for (const [night, [method, locale]] of METHODS.entries()) {
  test.describe(method, () => {
    for (const [run, outcome] of OUTCOMES.entries()) {
      test(`forced ${outcome}`, async ({ page }, testInfo) => {
        // A timeout's resend may meet the background resolver's: a 409 (still processing) is expected then.
        const errors = await watchForErrors(page, { allowNetworkErrors: outcome === "timeout" });
        const holdId = await holdAnyRoom(page.request, openStay("matrix", night, testInfo), run, locale);
        try {
          await page.goto(`/${locale}/book/${holdId}?mockPayment=${outcome}`);
          await fillGuest(page, locale);
          await chooseMethod(page, method);
          await pay(page, testInfo);

          if (outcome === "success") {
            await expectConfirmation(page, locale);
          } else if (outcome === "decline") {
            await finishAt(page, method);
            const declined = page.getByTestId("screen-declined");
            await expect(declined).toContainText(text(locale, "booking", "screens.declined.title"));
            const [booking] = await bookingsOfHold(holdId);
            const code = booking?.payment.attempts.find((attempt) => attempt.declineCode)?.declineCode;
            if (!code) throw new Error("the decline has no code");
            const reason = `screens.declineReasons.${code}` as Parameters<typeof text<"booking">>[2];
            await expect(declined).toContainText(text(locale, "booking", reason));
            // The rooms stay held for another method.
            await expect(page.getByTestId("hold-countdown")).toBeVisible();
            expect([booking?.status, booking?.payment.declines, booking?.payment.paidAmount]).toEqual([
              "pending",
              1,
              0,
            ]);
          } else {
            const pending = page.getByTestId("screen-pending");
            await expect(pending).toContainText(text(locale, "booking", "screens.pending.title"));
            await pending.getByRole("button", { name: text(locale, "booking", "screens.checkAgain") }).click();
            await finishAt(page, method);
            await expectConfirmation(page, locale);
          }

          if (outcome !== "decline") {
            const bookings = await bookingsOfHold(holdId);
            expect(bookings).toHaveLength(1);
            const [booking] = bookings;
            expect([booking?.status, booking?.payment.method]).toEqual(["confirmed", method]);
            expect(booking && succeeded(booking, "authorize")).toBe(1);
            // A card is captured after the confirmation; wallets charge at once.
            await expect
              .poll(async () => (await bookingsOfHold(holdId))[0]?.payment.paidAmount)
              .toBe(booking?.quote.total);
          }
          expect(errors).toEqual([]);
        } finally {
          await cancelBookingsOf(holdId);
        }
      });
    }
  });
}
