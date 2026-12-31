import type { Stay } from "@gahyki/thehotel";
import { expect, type Page, type TestInfo } from "@playwright/test";
import { text } from "../support/messages";
import { LOCALES, type Locale, OPEN_STAYS, plan } from "../support/plan";

// The booking slice of the open nights (OPEN_STAYS.booking): each scenario has one night per run (locale ×
// project), so a run has the building's four units to itself and a retry finds another.
export const LANES = {
  flow: 0,
  decline: 1,
  timeout: 2,
  aborted: 3,
  walletApprove: 4,
  walletCancel: 5,
  expiry: 6,
  phoneBar: 7,
} as const;

const RUNS = LOCALES.length * 2;

/** 0..9: this run's place among the ten locale × project runs of one scenario. */
export function runIndex(locale: Locale, testInfo: TestInfo): number {
  return LOCALES.indexOf(locale) * 2 + (testInfo.project.name === "mobile" ? 1 : 0);
}

/** Run `run`'s night of a scenario. */
export function lane(name: keyof typeof LANES, run: number): Stay {
  const index = OPEN_STAYS.booking[0] + LANES[name] * RUNS + run;
  const stay = plan.open[index];
  if (index >= OPEN_STAYS.booking[1] || !stay) throw new Error(`no open night ${index}`);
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

/** The hold countdown's minutes and seconds, as seconds. */
export async function secondsLeft(page: Page): Promise<number> {
  const countdown = page.getByTestId("hold-countdown");
  await expect(countdown).toHaveText(/\b\d+:\d\d\b/);
  const [, minutes, seconds] = /\b(\d+):(\d\d)\b/.exec((await countdown.textContent()) ?? "") ?? [];
  return Number(minutes) * 60 + Number(seconds);
}

export async function expectConfirmation(page: Page, locale: Locale): Promise<string> {
  await page.waitForURL(new RegExp(`/${locale}/book/confirmation/[0-9a-f-]{36}$`));
  await expect(page.locator("html")).toHaveAttribute("lang", locale);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(text(locale, "booking", "confirmation.title"));
  await expect(page.getByTestId("booking-reference")).toHaveText(/^[A-Z0-9]{10}$/);
  await expect(page.getByText(text(locale, "booking", "confirmation.emailed"))).toBeVisible();
  return page.url().split("/").at(-1) as string;
}

/** The stand-in provider page (payments section) offers Approve and Cancel, in the page or in the phone's bar. */
export async function decideAtProvider(page: Page, decision: "approve" | "cancel"): Promise<void> {
  await page.waitForURL(/\/mock-pay\//);
  await page.locator(`button[data-decision="${decision}"]:visible`).click();
}
