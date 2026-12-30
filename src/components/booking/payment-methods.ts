import type { Locale } from "@gahyki/thehotel/client";
import type { PaymentMethod } from "@gahyki/thehotel/payments";

const ORDER: Record<Locale, readonly PaymentMethod[]> = {
  en: ["card", "alipay", "wechat_pay", "kakao_pay"],
  ja: ["card", "alipay", "wechat_pay", "kakao_pay"],
  "zh-CN": ["alipay", "wechat_pay", "card", "kakao_pay"],
  "zh-TW": ["card", "alipay", "wechat_pay", "kakao_pay"],
  ko: ["kakao_pay", "card", "alipay", "wechat_pay"],
};

/** All four methods, the ones a locale's guests use most first; the first one is preselected. */
export function methodOrder(locale: Locale): readonly PaymentMethod[] {
  return ORDER[locale];
}

/** Wallets finish at the provider (a redirect or a QR code); the card pays in place. */
export function isWallet(method: PaymentMethod): boolean {
  return method !== "card";
}

/**
 * The mock card element's token. It stands for what a provider's card element returns; no card number is ever
 * asked for or sent. Wallets send no token.
 */
export function paymentToken(method: PaymentMethod, random: (bytes: Uint8Array) => Uint8Array): string | null {
  if (method !== "card") return null;
  // TODO: integrate real card provider call (tokenize in the provider's own card element, e.g. a payment method id)
  const hex = Array.from(random(new Uint8Array(12)), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `tok_mock_${hex}`;
}
