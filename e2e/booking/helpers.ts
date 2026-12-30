import { readFileSync } from "node:fs";
import { createHotelDb, createHotelDeps, type HotelDb, isHotelError, type Stay } from "@gahyki/thehotel";
import { type BookingView, cancelBooking, getBooking } from "@gahyki/thehotel/booking";
import { getHold, type HoldView } from "@gahyki/thehotel/inventory";
import { createFakePaymentPort, createTestAdmin } from "@gahyki/thehotel/testing";
import { expect, type Page, type TestInfo } from "@playwright/test";
import { SLUGS, seedPlan, seedToday } from "../../src/seed/plan.ts";

export const LOCALES = ["en", "zh-CN", "zh-TW", "ja", "ko"] as const;
export type Locale = (typeof LOCALES)[number];

export const plan = seedPlan(seedToday());

// The open nights this section books on: the last eight of the seed's 64, one per scenario. Within a night each run
// (locale × project) takes another room type, so no two runs, and no other section's run on that night, share a room.
export const LANES = {
  flow: 56,
  decline: 57,
  timeout: 58,
  aborted: 59,
  walletApprove: 60,
  walletCancel: 61,
  expiry: 62,
  phoneBar: 63,
} as const;

type Tree = { [key: string]: Tree | string };
const cache = new Map<Locale, Tree>();

/** A message of messages/<locale>/booking.json, to check the page speaks the locale. */
export function text(locale: Locale, path: string): string {
  if (!cache.has(locale)) cache.set(locale, JSON.parse(readFileSync(`messages/${locale}/booking.json`, "utf8")));
  let node: Tree | string | undefined = cache.get(locale);
  for (const key of path.split(".")) node = typeof node === "object" ? node[key] : undefined;
  if (typeof node !== "string") throw new Error(`no message ${path}`);
  return node;
}

/** 0..9: this run's place among the ten locale × project runs of one scenario. */
export function runIndex(locale: Locale, testInfo: TestInfo): number {
  return LOCALES.indexOf(locale) * 2 + (testInfo.project.name === "mobile" ? 1 : 0);
}

type Offer = {
  tier: { kind: string };
  availableRooms: number;
  ratePlans: { ratePlanId: string; refundable: boolean }[];
};

/**
 * Holds a room the way the property page does (POST /api/hotel/holds from this browser, so the hold cookie is set),
 * on `stay`, picking the run's room type among the rooms free at every property.
 */
export async function holdRoom(page: Page, stay: Stay, run: number, locale: Locale = "en"): Promise<string> {
  const offers: Offer[] = [];
  for (const slug of Object.values(SLUGS)) {
    const query = `checkIn=${stay.checkIn}&checkOut=${stay.checkOut}&adults=2&children=0&rooms=1`;
    const response = await page.request.get(`/api/hotel/properties/${slug}?${query}`);
    expect(response.ok(), `${response.status()} ${await response.text()}`).toBe(true);
    offers.push(...((await response.json()).data.offers as Offer[]));
  }
  // Rooms with the most left first, so a run never takes a room type's last room.
  const usable = offers
    .filter((offer) => offer.availableRooms >= 2)
    .sort((a, b) => b.availableRooms - a.availableRooms);
  const offer = usable[run % usable.length];
  const ratePlan = offer?.ratePlans.find((plan) => plan.refundable);
  if (!ratePlan) throw new Error(`no free room for ${stay.checkIn}`);
  const response = await page.request.post(`/api/hotel/holds?locale=${locale}`, {
    data: {
      ratePlanId: ratePlan.ratePlanId,
      checkIn: stay.checkIn,
      checkOut: stay.checkOut,
      adults: 2,
      children: 0,
      rooms: 1,
    },
  });
  expect(response.status(), await response.text()).toBe(201);
  return (await response.json()).data.id as string;
}

export function lane(name: keyof typeof LANES): Stay {
  const stay = plan.open[LANES[name]];
  if (!stay) throw new Error(`no open night ${LANES[name]}`);
  return stay;
}

/** Native-script names (with their passport forms) and phones of guests from each market. */
const GUESTS: Record<Locale, { names: [string, string, string?, string?]; country: string; phone: string }> = {
  en: { names: ["Emily", "Clark"], country: "", phone: "+61 412 345 678" },
  ja: { names: ["花子", "山田", "Hanako", "Yamada"], country: "JP", phone: "090-1234-5678" },
  "zh-CN": { names: ["小明", "王", "Xiaoming", "Wang"], country: "CN", phone: "139 1234 5678" },
  "zh-TW": { names: ["美玲", "陳", "Mei-Ling", "Chen"], country: "TW", phone: "0912 345 678" },
  ko: { names: ["민준", "김", "Minjun", "Kim"], country: "KR", phone: "010-1234-5678" },
};

export function guestName(locale: Locale): string {
  const [given, family] = GUESTS[locale].names;
  if (locale === "en") return `${given} ${family}`;
  return locale === "ja" ? `${family} ${given}` : `${family}${given}`;
}

export async function fillGuest(page: Page, locale: Locale): Promise<void> {
  const { names, country, phone } = GUESTS[locale];
  const [given, family, givenLatin, familyLatin] = names;
  await page.locator("#guest-givenName").fill(given);
  await page.locator("#guest-familyName").fill(family);
  if (givenLatin && familyLatin) {
    await page.locator("#guest-givenNameLatin").fill(givenLatin);
    await page.locator("#guest-familyNameLatin").fill(familyLatin);
  }
  await page.locator("#guest-email").fill(`guest+${locale}@example.com`);
  await page.locator("#guest-phoneCountry").selectOption(country);
  await page.locator("#guest-phone").fill(phone);
  await page.locator("#guest-acceptTerms").check();
}

export async function chooseMethod(page: Page, method: "card" | "alipay" | "wechat_pay" | "kakao_pay"): Promise<void> {
  await page.locator(`input[name="payment-method"][value="${method}"]`).check();
}

/** Pay: the phone bottom bar's button on phones, the one in the payment step elsewhere. */
export async function pay(page: Page, testInfo: TestInfo): Promise<void> {
  const button =
    testInfo.project.name === "mobile"
      ? page.locator('[data-bottom-bar="page"] button[type="submit"]')
      : page.locator('[data-testid="pay-step"] button[type="submit"]');
  await button.click();
}

export async function expectConfirmation(page: Page, locale: Locale): Promise<string> {
  await page.waitForURL(new RegExp(`/${locale}/book/confirmation/[0-9a-f-]{36}$`));
  await expect(page.locator("html")).toHaveAttribute("lang", locale);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(text(locale, "confirmation.title"));
  await expect(page.getByTestId("booking-reference")).toHaveText(/^[A-Z0-9]{10}$/);
  await expect(page.getByText(text(locale, "confirmation.emailed"))).toBeVisible();
  return page.url().split("/").at(-1) as string;
}

/** The stand-in provider page (payments section) offers Approve and Cancel, in the page or in the phone's bar. */
export async function decideAtProvider(page: Page, decision: "approve" | "cancel"): Promise<void> {
  await page.waitForURL(/\/mock-pay\//);
  await page.locator(`button[data-decision="${decision}"]:visible`).click();
}

/** Fails the test on any CSP violation, console error or page error (network failures a test caused are allowed). */
export function watchErrors(page: Page, allowNetworkErrors = false): string[] {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    if (allowNetworkErrors && message.text().startsWith("Failed to load resource")) return;
    errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

export async function reportCsp(page: Page): Promise<void> {
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      console.error(`CSP violation: ${event.violatedDirective} ${event.blockedURI}`);
    });
  });
}

let db: HotelDb | undefined;
function hotelDb(): HotelDb {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Set DATABASE_URL to the E2E server's database");
  db ??= createHotelDb({ url, poolMax: 1 });
  return db;
}

/** Every booking TheHotel has for a hold (at most one may exist), read from the server's database. */
export async function bookingsOfHold(holdId: string): Promise<BookingView[]> {
  const deps = createHotelDeps({ db: hotelDb() });
  const rows = await hotelDb().orm.public.Booking.where({ holdId }).select("id").all();
  return Promise.all(rows.map((row) => getBooking(deps, row.id)));
}

/** The hold as the server has it now. */
export async function holdOf(holdId: string): Promise<HoldView> {
  return getHold(createHotelDeps({ db: hotelDb() }), holdId);
}

/**
 * Gives a test's booked room back afterwards (a staff cancellation, refunds through a stand-in port), so retries
 * and other sections' tests find the same night as the seed left it.
 */
export async function cancelBookingsOf(holdId: string): Promise<void> {
  const deps = { ...createHotelDeps({ db: hotelDb() }), payments: createFakePaymentPort() };
  const admin = await createTestAdmin();
  for (const booking of await bookingsOfHold(holdId)) {
    if (booking.status !== "confirmed") continue;
    // A capture may still be settling right after the confirmation.
    await expect
      .poll(
        async () => {
          try {
            await cancelBooking(deps, { bookingId: booking.id, admin, reason: "E2E clean-up" });
            return "cancelled";
          } catch (error) {
            if (isHotelError(error) && error.code === "PAYMENT_IN_PROGRESS") return error.code;
            throw error;
          }
        },
        { timeout: 15_000 },
      )
      .toBe("cancelled");
  }
}

export function succeeded(booking: BookingView, operation: "authorize" | "capture"): number {
  return booking.payment.attempts.filter((attempt) => attempt.operation === operation && attempt.status === "succeeded")
    .length;
}
