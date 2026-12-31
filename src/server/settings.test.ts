import { readFileSync } from "node:fs";
import { createHotelDb, createHotelDeps } from "@gahyki/thehotel";
import { describe, expect, it } from "vitest";
import { hotelI18nSettings } from "@/i18n/hotel";
import { formatPropertyAddress } from "@/lib/address";
import { GUEST_NAMES } from "@/lib/names";
import { PAYMENT_METHODS } from "@/payments/methods";
import { hotelSettings, SITE_SETTINGS } from "./settings";

const secret = "s".repeat(32);
const placeholder = readFileSync(".env.example", "utf8").match(/^HOTEL_CLIENT_KEY_SECRET=(.+)$/m)?.[1];

describe("hotelSettings", () => {
  it("tells TheHotel the site's languages, payment methods, name rules and address order in every environment", () => {
    for (const env of [{}, { VERCEL: "1", HOTEL_CLIENT_KEY_SECRET: secret }]) {
      expect(hotelSettings(env)).toMatchObject({
        i18n: hotelI18nSettings,
        paymentMethods: PAYMENT_METHODS,
        guestNames: { latinForm: "required", familyName: "required" },
        formatPropertyAddress,
        scarcityThreshold: 1,
      });
    }
    expect(GUEST_NAMES).toEqual({ latinForm: "required", familyName: "required" });
  });

  it("turns the per-client hold cap off locally", () => {
    expect(hotelSettings({})).toEqual({ ...SITE_SETTINGS, clientIpHeader: null, clientKeySecret: null });
  });

  it("reads the client IP from the header Vercel sets, keyed by the secret", () => {
    expect(hotelSettings({ VERCEL: "1", HOTEL_CLIENT_KEY_SECRET: secret })).toEqual({
      ...SITE_SETTINGS,
      clientIpHeader: "x-real-ip",
      clientKeySecret: secret,
    });
  });

  it.each([undefined, "", "short", placeholder])("refuses to run on Vercel with the secret %j", (value) => {
    expect(() => hotelSettings({ VERCEL: "1", HOTEL_CLIENT_KEY_SECRET: value })).toThrow(/HOTEL_CLIENT_KEY_SECRET/);
  });

  it("finds .env.example's placeholder, long enough to pass the length check alone", () => {
    expect(placeholder?.length).toBeGreaterThanOrEqual(32);
  });

  it("is accepted by TheHotel", () => {
    const db = createHotelDb({ url: undefined });
    const deps = createHotelDeps({ db, settings: hotelSettings({ VERCEL: "1", HOTEL_CLIENT_KEY_SECRET: secret }) });
    expect(deps.settings.clientIpHeader).toBe("x-real-ip");
    expect(deps.settings.scarcityThreshold).toBe(1);
    expect(deps.settings.i18n).toMatchObject({ locales: ["en", "zh-CN", "zh-TW", "ja", "ko"], defaultLocale: "ja" });
    expect(deps.settings.paymentMethods).toEqual(["card", "alipay", "wechat_pay", "kakao_pay"]);
  });

  it("shortens holds only with a whole number of minutes from 1 to 60", () => {
    expect(hotelSettings({ HOTEL_HOLD_MINUTES: "1" }).holdMinutes).toBe(1);
    for (const value of ["0", "61", "1.5", "abc"]) {
      expect(() => hotelSettings({ HOTEL_HOLD_MINUTES: value })).toThrow(/HOTEL_HOLD_MINUTES/);
    }
  });

  it("never shortens holds on Vercel", () => {
    expect(hotelSettings({ VERCEL: "1", HOTEL_CLIENT_KEY_SECRET: secret, HOTEL_HOLD_MINUTES: "1" })).not.toHaveProperty(
      "holdMinutes",
    );
  });
});
