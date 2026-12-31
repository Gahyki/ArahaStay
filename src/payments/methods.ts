// The payment methods this site registers with TheHotel (settings.paymentMethods): one mock adapter each.
export const PAYMENT_METHODS = ["card", "alipay", "wechat_pay", "kakao_pay"] as const;

export type MockMethod = (typeof PAYMENT_METHODS)[number];

export function isMockMethod(value: unknown): value is MockMethod {
  return typeof value === "string" && (PAYMENT_METHODS as readonly string[]).includes(value);
}
