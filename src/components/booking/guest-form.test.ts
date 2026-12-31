import { createRequire } from "node:module";
import { type GuestInput, validateGuestInput as validate } from "@gahyki/thehotel/client";
import { describe, expect, it } from "vitest";
import { hotelI18nSettings } from "@/i18n/hotel";
import { routing } from "@/i18n/routing";
import { GUEST_NAMES } from "@/lib/names";
import {
  checkGuestFields,
  displayName,
  emptyGuestFields,
  errorsFromIssues,
  fieldErrorKey,
  fieldOrder,
  type GuestFields,
  guestDraft,
  latinNeeded,
  nameOrder,
  toGuestInput,
  withGuestDraft,
} from "./guest-form";
import { defaultPhoneCountry, PRIORITY_COUNTRIES, phoneCountries } from "./phone-countries";

const LOCALES = routing.locales;
// TheHotel's own check with the site's locales and name rules, as the server runs it.
const validateGuestInput = (input: GuestInput) => validate(input, hotelI18nSettings, GUEST_NAMES);

const filled = (overrides: Partial<GuestFields>): GuestFields => ({
  ...emptyGuestFields("JP"),
  givenName: "Hanako",
  familyName: "Yamada",
  email: "hanako@example.com",
  phone: "090-1234-5678",
  acceptTerms: true,
  ...overrides,
});

describe("name order", () => {
  it("puts the family name first in Japanese, Chinese and Korean, the given name first in English", () => {
    expect(nameOrder("en")).toEqual(["givenName", "familyName"]);
    for (const locale of ["ja", "zh-CN", "zh-TW", "ko"] as const) {
      expect(nameOrder(locale)).toEqual(["familyName", "givenName"]);
    }
  });

  it("focuses fields in the order they are shown, Latin forms after the native names", () => {
    expect(fieldOrder("ko").slice(0, 4)).toEqual(["familyName", "givenName", "familyNameLatin", "givenNameLatin"]);
    expect(fieldOrder("en").slice(0, 4)).toEqual(["givenName", "familyName", "givenNameLatin", "familyNameLatin"]);
    expect(fieldOrder("en").slice(4)).toEqual([
      "email",
      "phoneCountry",
      "phone",
      "specialRequests",
      "method",
      "acceptTerms",
    ]);
  });

  it("writes CJK names family first, Chinese and Korean without a space", () => {
    expect(displayName({ givenName: "小明", familyName: "王" }, "zh-CN")).toBe("王小明");
    expect(displayName({ givenName: "민준", familyName: "김" }, "ko")).toBe("김민준");
    expect(displayName({ givenName: "花子", familyName: "山田" }, "ja")).toBe("山田 花子");
    expect(displayName({ givenName: "はなこ", familyName: "山田" }, "en")).toBe("山田 はなこ");
    expect(displayName({ givenName: "Hanako", familyName: "Yamada" }, "ja")).toBe("Hanako Yamada");
  });

  it("writes other scripts given name first, as the email does", () => {
    expect(displayName({ givenName: "Иван", familyName: "Петров" }, "en")).toBe("Иван Петров");
    expect(displayName({ givenName: "สมชาย", familyName: "ใจดี" }, "ko")).toBe("สมชาย ใจดี");
    expect(displayName({ givenName: "Taro", familyName: "山田" }, "ja")).toBe("Taro 山田");
  });
});

describe("Latin-script names", () => {
  it.each([
    ["Han", "小明", "王"],
    ["Hangul", "민준", "김"],
    ["hiragana", "はなこ", "やまだ"],
    ["katakana", "ハナコ", "ヤマダ"],
  ])("are required for %s names", (_script, givenName, familyName) => {
    expect(latinNeeded({ givenName, familyName })).toEqual({ givenName: true, familyName: true, any: true });
    const errors = checkGuestFields(filled({ givenName, familyName }));
    expect(errors.givenNameLatin).toBe("NAME_ROMANIZATION_REQUIRED");
    expect(errors.familyNameLatin).toBe("NAME_ROMANIZATION_REQUIRED");
  });

  it("are not asked for Latin names, and only the non-Latin part must have one", () => {
    expect(latinNeeded({ givenName: "Hanako", familyName: "Yamada" }).any).toBe(false);
    expect(latinNeeded({ givenName: "", familyName: "" }).any).toBe(false);
    const errors = checkGuestFields(filled({ familyName: "Kim", givenName: "민준" }));
    expect(errors.givenNameLatin).toBe("NAME_ROMANIZATION_REQUIRED");
    expect(errors.familyNameLatin).toBeUndefined();
  });

  it("must themselves be Latin script", () => {
    const errors = checkGuestFields(
      filled({ givenName: "小明", familyName: "王", givenNameLatin: "小明", familyNameLatin: "Wang" }),
    );
    expect(errors).toEqual({ givenNameLatin: "NAME_ROMANIZATION_REQUIRED" });
  });

  it("accept full-width Latin letters, as TheHotel folds them", () => {
    expect(
      checkGuestFields(
        filled({ givenName: "小明", familyName: "王", givenNameLatin: "Ｘｉａｏ", familyNameLatin: "Wang" }),
      ),
    ).toEqual({});
  });
});

describe("toGuestInput", () => {
  it("maps a Taiwanese guest to the GuestInput TheHotel accepts", () => {
    const fields = filled({
      givenName: " 美玲 ",
      familyName: "陳",
      givenNameLatin: " Mei-Ling ",
      familyNameLatin: "Chen",
      email: " MeiLing@Example.com ",
      phoneCountry: "TW",
      phone: "0912 345 678",
      specialRequests: "  Late arrival around 22:00  ",
    });
    const input = toGuestInput(fields, "zh-TW");
    expect(input).toEqual<GuestInput>({
      givenName: "美玲",
      familyName: "陳",
      givenNameLatin: "Mei-Ling",
      familyNameLatin: "Chen",
      email: "MeiLing@Example.com",
      phone: "0912 345 678",
      phoneCountry: "TW",
      locale: "zh-TW",
      marketingEmailConsent: false,
      specialRequests: "Late arrival around 22:00",
    });
    const valid = validateGuestInput(input);
    expect(valid.phoneE164).toBe("+886912345678");
    expect(valid.nameScript).toBe("Hani");
  });

  it("sends no Latin forms once the native name is Latin again", () => {
    const input = toGuestInput(filled({ givenNameLatin: "Hanako", familyNameLatin: "Yamada" }), "ja");
    expect(input.givenNameLatin).toBeNull();
    expect(input.familyNameLatin).toBeNull();
    expect(validateGuestInput(input).givenNameLatin).toBe("Hanako");
  });

  it("sends marketing consent only when ticked, and empty requests as null", () => {
    expect(emptyGuestFields("").marketingEmailConsent).toBe(false);
    expect(toGuestInput(filled({}), "en")).toMatchObject({ marketingEmailConsent: false, specialRequests: null });
    expect(toGuestInput(filled({ marketingEmailConsent: true }), "en").marketingEmailConsent).toBe(true);
  });

  it.each([
    ["JP", "090-1234-5678", "+819012345678"],
    ["KR", "010-1234-5678", "+821012345678"],
    ["CN", "139 1234 5678", "+8613912345678"],
    ["TW", "0912-345-678", "+886912345678"],
    ["", "+886 912 345 678", "+886912345678"],
  ])("sends the phone as typed with country %s", (phoneCountry, phone, e164) => {
    const input = toGuestInput(filled({ phoneCountry, phone }), "en");
    expect(input.phone).toBe(phone);
    expect(input.phoneCountry).toBe(phoneCountry === "" ? null : phoneCountry);
    expect(validateGuestInput(input).phoneE164).toBe(e164);
  });
});

describe("local checks", () => {
  it("passes a complete form", () => {
    expect(checkGuestFields(filled({}))).toEqual({});
  });

  it("asks for names, email, phone, a country for national numbers and the terms", () => {
    expect(
      checkGuestFields({ ...emptyGuestFields(""), phone: "090-1234-5678", specialRequests: "x".repeat(1001) }),
    ).toEqual({
      givenName: "NAME_INVALID",
      familyName: "NAME_INVALID",
      email: "EMAIL_INVALID",
      phoneCountry: "PHONE_INVALID",
      specialRequests: "VALIDATION_FAILED",
      acceptTerms: "VALIDATION_FAILED",
    });
    expect(checkGuestFields(filled({ givenName: "<b>Emily" })).givenName).toBe("NAME_INVALID");
    // As TheHotel refuses it.
    expect(() => validateGuestInput(toGuestInput(filled({ givenName: "<b>Emily" }), "en"))).toThrow(
      expect.objectContaining({ details: { issues: [{ path: "guest.givenName", code: "NAME_INVALID" }] } }),
    );
    // TheHotel folds the Latin form first, so a full-width bracket (a Japanese IME) is refused as well.
    for (const givenNameLatin of ["Taro<", "Taro＜"]) {
      const latinMarkup = { givenName: "太郎", familyName: "山田", givenNameLatin, familyNameLatin: "Yamada" };
      expect(checkGuestFields(filled(latinMarkup)).givenNameLatin).toBe("NAME_INVALID");
      expect(() => validateGuestInput(toGuestInput(filled(latinMarkup), "ja"))).toThrow(
        expect.objectContaining({ details: { issues: [{ path: "guest.givenNameLatin", code: "NAME_INVALID" }] } }),
      );
    }
    // A Latin name is its own Latin form: TheHotel refuses that form, which has no field here, so the name shows it.
    expect(checkGuestFields(filled({ givenName: "Emily＞" })).givenName).toBe("NAME_INVALID");
    expect(() => validateGuestInput(toGuestInput(filled({ givenName: "Emily＞" }), "en"))).toThrow(
      expect.objectContaining({ details: { issues: [{ path: "guest.givenNameLatin", code: "NAME_INVALID" }] } }),
    );
    expect(checkGuestFields(filled({ phone: "" })).phone).toBe("PHONE_INVALID");
    expect(checkGuestFields(filled({ phoneCountry: "", phone: "+81 90 1234 5678" })).phoneCountry).toBeUndefined();
    expect(checkGuestFields(filled({ specialRequests: "x".repeat(1000) })).specialRequests).toBeUndefined();
  });

  it("accepts a full-width email and phone, as TheHotel does", () => {
    const fields = filled({ email: "ｈａｎａｋｏ＠ｅｘａｍｐｌｅ．ｃｏｍ", phone: "０９０-１２３４-５６７８" });
    expect(checkGuestFields(fields)).toEqual({});
    const valid = validateGuestInput(toGuestInput(fields, "ja"));
    expect([valid.email, valid.phoneE164]).toEqual(["hanako@example.com", "+819012345678"]);
    expect(checkGuestFields(filled({ email: "ｈａｎａｋｏ＠example" })).email).toBe("EMAIL_INVALID");
  });
});

describe("server issues", () => {
  it("map to the fields they name; unknown paths are left out", () => {
    expect(
      errorsFromIssues([
        { path: "guest.givenNameLatin", code: "NAME_ROMANIZATION_REQUIRED" },
        { path: "guest.email", code: "EMAIL_INVALID" },
        { path: "guest.phone", code: "PHONE_INVALID" },
        { path: "guest.phoneCountry", code: "PHONE_INVALID" },
        { path: "guest.specialRequests", code: "VALIDATION_FAILED" },
        { path: "acceptTerms", code: "VALIDATION_FAILED" },
        { path: "payment.method", code: "VALIDATION_FAILED" },
        { path: "holdId", code: "VALIDATION_FAILED" },
      ]),
    ).toEqual({
      givenNameLatin: "NAME_ROMANIZATION_REQUIRED",
      email: "EMAIL_INVALID",
      phone: "PHONE_INVALID",
      phoneCountry: "PHONE_INVALID",
      specialRequests: "VALIDATION_FAILED",
      acceptTerms: "VALIDATION_FAILED",
      method: "VALIDATION_FAILED",
    });
  });

  it("map exactly what TheHotel's own validation reports", () => {
    let issues: { path: string; code: string }[] = [];
    try {
      validateGuestInput(
        toGuestInput(filled({ givenName: "민준", familyName: "김", email: "nope", phone: "12" }), "ko"),
      );
    } catch (error) {
      issues = (error as { details: { issues: typeof issues } }).details.issues;
    }
    expect(errorsFromIssues(issues as never)).toEqual({
      givenNameLatin: "NAME_ROMANIZATION_REQUIRED",
      familyNameLatin: "NAME_ROMANIZATION_REQUIRED",
      email: "EMAIL_INVALID",
      phone: "PHONE_INVALID",
    });
  });

  it("each have a message", () => {
    expect(fieldErrorKey("givenNameLatin", "NAME_INVALID")).toBe("latinInvalid");
    expect(fieldErrorKey("familyNameLatin", "NAME_ROMANIZATION_REQUIRED")).toBe("latinRequired");
    expect(fieldErrorKey("method", "VALIDATION_FAILED")).toBe("general");
    expect(fieldErrorKey("phoneCountry", "PHONE_INVALID")).toBe("phoneCountry");
  });
});

describe("phone countries", () => {
  it.each(LOCALES)("lists +81, +82, +86 and +886 first, then every other country by name (%s)", (locale) => {
    const { priority, others } = phoneCountries(locale);
    expect(priority.map(({ code, dial }) => `${code}+${dial}`)).toEqual(["JP+81", "KR+82", "CN+86", "TW+886"]);
    expect(others.some(({ code }) => (PRIORITY_COUNTRIES as readonly string[]).includes(code))).toBe(false);
    expect(priority.length + others.length).toBe(245);
    expect(others.find(({ code }) => code === "HK")?.dial).toBe("852");
    expect(others.find(({ code }) => code === "US")?.dial).toBe("1");
    const names = others.map(({ name }) => name);
    expect(names).toEqual([...names].sort(new Intl.Collator(locale).compare));
  });

  it("names countries in the page's language", () => {
    expect(phoneCountries("ja").priority.map(({ name }) => name)).toEqual(["日本", "韓国", "中国", "台湾"]);
    expect(phoneCountries("zh-TW").priority[3]?.name).toBe("台灣");
    expect(phoneCountries("ko").priority[1]?.name).toBe("한국");
  });

  it("preselects the locale's country, none in English", () => {
    expect(defaultPhoneCountry("ja")).toBe("JP");
    expect(defaultPhoneCountry("ko")).toBe("KR");
    expect(defaultPhoneCountry("zh-CN")).toBe("CN");
    expect(defaultPhoneCountry("zh-TW")).toBe("TW");
    expect(defaultPhoneCountry("en")).toBe("");
  });

  it("match the countries and calling codes of the libphonenumber-js TheHotel reads phones with", () => {
    // Resolved from TheHotel's own package, so moving the TheHotel pin checks its version.
    const load = createRequire(createRequire(import.meta.url).resolve("@gahyki/thehotel/package.json"));
    const phones = load("libphonenumber-js/max") as {
      getCountries(): string[];
      getCountryCallingCode(country: string): string;
    };
    const { priority, others } = phoneCountries("en");
    const listed = [...priority, ...others].map(({ code, dial }) => `${code}+${dial}`).sort();
    expect(listed).toEqual(
      phones
        .getCountries()
        .map((code) => `${code}+${phones.getCountryCallingCode(code)}`)
        .sort(),
    );
  });
});

describe("the form's draft in the tab", () => {
  it("brings back what was typed, but never a consent", () => {
    const typed = filled({
      givenName: "민준",
      givenNameLatin: "Minjun",
      marketingEmailConsent: true,
      acceptTerms: true,
    });
    const back = withGuestDraft(emptyGuestFields("KR"), guestDraft(typed));
    expect(back).toEqual({ ...typed, marketingEmailConsent: false, acceptTerms: false });
    expect(guestDraft(typed)).not.toMatch(/acceptTerms|marketing/);
  });

  it("ignores anything that is not a draft", () => {
    const empty = emptyGuestFields("JP");
    for (const draft of [null, "", "{", "[]", "null", '{"email": 5, "acceptTerms": true, "x": "y"}']) {
      expect(withGuestDraft(empty, draft)).toEqual(empty);
    }
  });
});
