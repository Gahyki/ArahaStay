import { readdir } from "node:fs/promises";
import { DEFAULT_SETTINGS } from "@gahyki/thehotel";
import { e2eMailDir } from "../../playwright.config";
import { holdRoom, placeBooking } from "../support/api";
import { cancelBookingsOf } from "../support/db";
import { text } from "../support/messages";
import { LOCALES, openStay, SLUGS } from "../support/plan";
import { vercelBaseURL } from "../support/servers";
import { expect, test } from "../support/test";

// This server runs as on Vercel (VERCEL=1) with ADMIN_LOCAL_ACCESS, MOCK_PAYMENT_CONTROLS, HOTEL_HOLD_MINUTES and
// MAIL_DIR set: none of them may work there. Vercel sets x-real-ip on every request, so these requests send one too.
test.use({ baseURL: vercelBaseURL, extraHTTPHeaders: { "x-real-ip": "203.0.113.10" } });

test("admin stays closed on a deployment, even with the local opt-in", async ({ page, request }) => {
  for (const path of ["/en/admin", "/ja/admin/inventory"]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(404);
    await expect(page.locator("main")).not.toContainText("SEED0000");
  }
  const api = await request.get("/api/hotel/admin/bookings");
  expect(api.status()).toBe(403);
  expect((await api.json()).error.code).toBe("ADMIN_ACCESS_DENIED");
});

test("health says the per-client hold cap is on, so VERCEL reached the runtime", async ({ request }) => {
  const response = await request.get("/api/hotel/health");
  expect((await response.json()).data).toMatchObject({ ok: true, properties: 3, holdCap: true });
});

test("the payment force switch and short holds do nothing on a deployment", async ({ request }, testInfo) => {
  const stay = openStay("vercel", 0, testInfo);
  const before = Date.now();
  const { holdId } = await holdRoom(request, { slug: SLUGS.miyakojima, stay });
  try {
    // TheHotel's full hold length, not HOTEL_HOLD_MINUTES=1.
    const hold = await request.get(`/api/hotel/holds/${holdId}`);
    const expiresAt = Date.parse((await hold.json()).data.expiresAt);
    expect(expiresAt - before).toBeGreaterThan((DEFAULT_SETTINGS.holdMinutes - 1) * 60_000);

    // A forced decline is ignored: the card is charged as usual.
    const booked = await placeBooking(request, { holdId, locale: "ja", method: "card", force: "decline" });
    expect(booked.outcome).toBe("confirmed");
    if (booked.outcome !== "confirmed") return;

    // Emails are only logged there (kind, locale and reference): nothing reaches the local mailbox.
    await new Promise((resolve) => setTimeout(resolve, 3_000));
    const files = await readdir(e2eMailDir).catch(() => [] as string[]);
    expect(files.filter((file) => file.includes(booked.booking.reference))).toEqual([]);
  } finally {
    await cancelBookingsOf(holdId);
  }
});

test.describe(() => {
  // Its own client address, so its hold does not count towards the other tests' hold cap.
  test.use({ extraHTTPHeaders: { "x-real-ip": "203.0.113.11" } });

  test("the guest form promises no email there, in every language", async ({ page }, testInfo) => {
    const { holdId } = await holdRoom(page.request, { slug: SLUGS.miyakojima, stay: openStay("vercel", 1, testInfo) });
    try {
      for (const locale of LOCALES) {
        await page.goto(`/${locale}/book/${holdId}`);
        await expect(page.locator("#guest-email-hint")).toHaveText(text(locale, "booking", "fields.emailHintDemo"));
      }
    } finally {
      await page.request.delete(`/api/hotel/holds/${holdId}`);
    }
  });
});
