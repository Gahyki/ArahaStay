import { createHotelDb, createHotelDeps } from "@gahyki/thehotel";
import { createBookingApi } from "@gahyki/thehotel/http";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { errorMessage } from "@/i18n/hotel";
import { apiLocale } from "./api-locale";
import { SITE_SETTINGS } from "./settings";

const ENDPOINT = "http://127.0.0.1:3000/api/hotel/holds";
const get = (query = "", headers: Record<string, string> = {}) => new NextRequest(`${ENDPOINT}${query}`, { headers });

describe("apiLocale", () => {
  it("takes a supported ?locale= over Accept-Language, in any case", () => {
    expect(apiLocale(get("?locale=en", { "accept-language": "ko" }))).toBe("en");
    expect(apiLocale(get("?locale=zh-tw"))).toBe("zh-TW");
  });

  it.each([
    [null, "ja"],
    ["fr-FR,fr;q=0.9", "ja"],
    ["*", "ja"],
    ["fr-FR,ko;q=0.5", "ko"],
    ["en-US,en;q=0.9", "en"],
    ["zh-HK", "zh-TW"],
    ["zh-Hant", "zh-TW"],
    ["zh", "zh-CN"],
  ])("without ?locale=, Accept-Language %s gives %s", (acceptLanguage, expected) => {
    expect(apiLocale(get("", acceptLanguage ? { "accept-language": acceptLanguage } : {}))).toBe(expected);
  });

  it("skips a locale the site does not have", () => {
    expect(apiLocale(get("?locale=fr", { "accept-language": "ko" }))).toBe("ko");
    expect(apiLocale(get("?locale=fr"))).toBe("ja");
  });

  it("is the language TheHotel's own answers take, Japanese by default", async () => {
    const api = createBookingApi({
      deps: createHotelDeps({ db: createHotelDb({ url: undefined }), settings: SITE_SETTINGS }),
      payments: () => {
        throw new Error("no payments");
      },
      adminGuard: () => null,
      guestAccess: () => false,
      basePath: "/api/hotel",
    });
    const refused = async (request: Request) => {
      const answer = await (await api.handle(request)).json();
      return { code: answer.error.code, message: answer.error.message };
    };
    // A hold the browser does not own: TheHotel answers HOLD_NOT_FOUND before it reads the database.
    const url = `${ENDPOINT}/00000000-0000-4000-8000-000000000000`;
    for (const [request, locale] of [
      [new Request(url), "ja"],
      [new Request(url, { headers: { "accept-language": "zh-HK" } }), "zh-TW"],
      [new Request(`${url}?locale=ko`, { headers: { "accept-language": "en" } }), "ko"],
    ] as const) {
      expect(apiLocale(request)).toBe(locale);
      expect(await refused(request)).toEqual({
        code: "HOLD_NOT_FOUND",
        message: errorMessage("HOLD_NOT_FOUND", locale),
      });
    }
  });
});
