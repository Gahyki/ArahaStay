import type { GuestNameRules } from "@gahyki/thehotel/client";

/** Guests also write a name in another script in Latin letters, as on their passport, and always give a family name. */
export const GUEST_NAMES: GuestNameRules = { latinForm: "required", familyName: "required" };

// TheHotel's rule for the email greeting and staff names (writesFamilyNameFirst), which its /client does not export.
const FAMILY_FIRST =
  /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Common}\p{Script=Inherited}]+$/u;

/** True when every letter of the name is Han, kana or Hangul (山田太郎, 김민준): it is written family name first. */
export function writesFamilyNameFirst(familyName: string, givenName: string): boolean {
  return FAMILY_FIRST.test(`${familyName}${givenName}`);
}
