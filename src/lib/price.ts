// Integer yen only. CLDR picks the symbol per locale: "JP¥" in zh-CN and ko keeps it from reading as yuan or won.
export function formatYen(amount: number, locale: string): string {
  if (!Number.isSafeInteger(amount) || amount < 0) {
    throw new RangeError(`Price must be a whole, non-negative number of yen, got ${amount}`);
  }
  return new Intl.NumberFormat(locale, { style: "currency", currency: "JPY" }).format(amount);
}
