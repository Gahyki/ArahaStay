import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PAYMENT_METHODS } from "../methods";
import { providers } from "../router";
import { MOCK_LOCALES, mockPagePath, readMockSession } from "./links";
import { MockProviderActions, MockProviderPage } from "./MockProviderPage";
import { mockStrings } from "./strings";

const session = {
  method: "kakao_pay" as const,
  session: "T1234567890123456789",
  amount: 52_800,
  currency: "JPY",
  bookingId: "0b5c6a1e-3f7d-4c2a-9e1b-2d4f6a8c0e12",
};

function forms(html: string) {
  return [...html.matchAll(/<form ([^>]*)>(.*?)<\/form>/g)].map(([, attributes, body]) => ({
    action: / action="([^"]+)"/.exec(` ${attributes}`)?.[1],
    method: / method="([^"]+)"/.exec(` ${attributes}`)?.[1],
    fields: Object.fromEntries([...(body ?? "").matchAll(/name="([^"]+)" value="([^"]*)"/g)].map(([, n, v]) => [n, v])),
    decision: /data-decision="(\w+)"/.exec(body ?? "")?.[1],
  }));
}

describe("the stand-in provider page", () => {
  it.each(MOCK_LOCALES)("%s: every string is there, in that language", (locale) => {
    const strings = mockStrings[locale];
    for (const method of PAYMENT_METHODS) {
      for (const text of [strings.title[method], strings.prompt[method]]) expect(text.trim()).not.toBe("");
    }
    for (const text of [strings.testMode, strings.approve, strings.cancel, strings.afterwards]) {
      expect(text.trim()).not.toBe("");
    }
    const html = renderToStaticMarkup(<MockProviderPage locale={locale} session={session} amount={<b>AMOUNT</b>} />);
    expect(html).toContain(strings.title.kakao_pay);
    expect(html).toContain(strings.testMode);
    expect(html).toContain("<b>AMOUNT</b>");
    expect(html).toContain(session.session);
  });

  it("the copy differs per language (no English left in the others)", () => {
    for (const locale of MOCK_LOCALES.filter((l) => l !== "en")) {
      expect(mockStrings[locale].testMode).not.toBe(mockStrings.en.testMode);
      expect(mockStrings[locale].approve).not.toBe(mockStrings.en.approve);
      expect(mockStrings[locale].prompt.card).not.toBe(mockStrings.en.prompt.card);
    }
  });

  it.each(PAYMENT_METHODS)("%s: Cancel and Approve send the guest back with the provider's own query", (method) => {
    const html = renderToStaticMarkup(<MockProviderActions locale="ko" session={{ ...session, method }} />);
    const found = forms(html);
    expect(found.map((form) => form.decision)).toEqual(["cancel", "approve"]);
    for (const form of found) {
      expect(form.action).toBe(`/ko/book/return/${session.bookingId}`);
      expect(form.method).toBe("get");
      const expected = providers[method].returnQuery(session.session, session, form.decision as "approve");
      expect(form.fields).toEqual(
        Object.fromEntries(Object.entries(expected).map(([k, v]) => [k, v.replace(/&/g, "&amp;")])),
      );
    }
  });
});

describe("provider page links", () => {
  const params = (path: string) => Object.fromEntries(new URL(path, "http://x.invalid").searchParams);

  it("round-trips the session and refuses any altered field", () => {
    const path = mockPagePath(session);
    expect(path.startsWith("/mock-pay/kakao_pay?")).toBe(true);
    const good = params(path);
    expect(readMockSession("kakao_pay", good)).toEqual(session);
    expect(readMockSession("alipay", good)).toBeNull();
    for (const [name, value] of [
      ["amount", "1"],
      ["currency", "USD"],
      ["session", "T9999999999999999999"],
      ["booking", "11111111-1111-4111-8111-111111111111"],
      ["sig", "0".repeat(32)],
    ] as const) {
      expect(readMockSession("kakao_pay", { ...good, [name]: value }), name).toBeNull();
    }
    expect(readMockSession("kakao_pay", { ...good, amount: ["1", "2"] })).toBeNull();
    expect(readMockSession("kakao_pay", { ...good, currency: "jpy" })).toBeNull();
    expect(readMockSession("bitcoin", good)).toBeNull();
  });
});
