import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { withApiLocale } from "./api-locale";

const ENDPOINT = "http://127.0.0.1:3000/api/hotel/holds";
const get = (query = "", headers: Record<string, string> = {}) => new NextRequest(`${ENDPOINT}${query}`, { headers });

describe("withApiLocale", () => {
  it("leaves a request that names a supported locale as it is", () => {
    const request = get("?locale=en", { "accept-language": "ko" });
    expect(withApiLocale(request)).toEqual({ request, locale: "en" });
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
  ])("without ?locale=, Accept-Language %s gives TheHotel ?locale=%s", (acceptLanguage, expected) => {
    const { request, locale } = withApiLocale(get("", acceptLanguage ? { "accept-language": acceptLanguage } : {}));
    expect(locale).toBe(expected);
    expect(new URL(request.url).searchParams.get("locale")).toBe(expected);
  });

  it("replaces a locale the site does not have and keeps the rest of the query", () => {
    const { request, locale } = withApiLocale(get("?search=SEED000001&locale=fr&status=confirmed"));
    expect(locale).toBe("ja");
    const query = new URL(request.url).searchParams;
    expect([...query]).toEqual([
      ["search", "SEED000001"],
      ["locale", "ja"],
      ["status", "confirmed"],
    ]);
  });

  it("keeps the method, path, headers and body", async () => {
    const headers = { "content-type": "application/json", host: "127.0.0.1:3000", cookie: "arahastay_holds=x" };
    const incoming = new NextRequest(ENDPOINT, { method: "POST", headers, body: '{"rooms":1}' });
    const { request } = withApiLocale(incoming);
    expect(request.method).toBe("POST");
    expect(new URL(request.url).pathname).toBe("/api/hotel/holds");
    for (const [name, value] of Object.entries(headers)) expect(request.headers.get(name)).toBe(value);
    expect(await request.json()).toEqual({ rooms: 1 });
  });
});
