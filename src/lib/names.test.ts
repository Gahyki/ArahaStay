import { describe, expect, it } from "vitest";
// TheHotel keeps the rule to itself; its built file is the one the email greeting uses.
import { writesFamilyNameFirst as thehotels } from "../../node_modules/@gahyki/thehotel/dist/profiles/validation.js";
import { writesFamilyNameFirst } from "./names";

const names: [string, string][] = [
  ["山田", "太郎"],
  ["山田", "はなこ"],
  ["김", "민준"],
  ["王", "小明"],
  ["Петров", "Иван"],
  ["Παπαδόπουλος", "Γιώργος"],
  ["ใจดี", "สมชาย"],
  ["Carter", "Emily"],
  ["山田", "Taro"],
  ["O'Brien", "Seán"],
];

describe("family name first", () => {
  it.each(names)("follows TheHotel for %s %s", (family, given) => {
    expect(writesFamilyNameFirst(family, given)).toBe(thehotels(family, given));
  });

  it("only for Han, kana and Hangul names", () => {
    expect(names.filter(([family, given]) => writesFamilyNameFirst(family, given))).toEqual(names.slice(0, 4));
  });
});
