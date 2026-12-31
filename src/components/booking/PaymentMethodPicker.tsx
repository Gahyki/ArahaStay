"use client";

import { CreditCard, type LucideIcon, QrCode, ShieldCheck, Smartphone, Wallet } from "lucide-react";
import { useTranslations } from "next-intl";
import type { MockMethod } from "@/payments/methods";

const ICONS: Record<MockMethod, LucideIcon> = {
  card: CreditCard,
  alipay: Wallet,
  wechat_pay: QrCode,
  kakao_pay: Smartphone,
};

type Props = {
  methods: readonly MockMethod[];
  value: MockMethod;
  disabled: boolean;
  onChange: (method: MockMethod) => void;
};

export function PaymentMethodPicker({ methods, value, disabled, onChange }: Props) {
  const t = useTranslations("booking.payment");
  return (
    <section aria-labelledby="payment-heading" className="space-y-4">
      <h2
        id="payment-heading"
        tabIndex={-1}
        className="font-display text-[1.375rem] leading-tight text-ink-900 cjk:text-[1.125rem] outline-none"
      >
        {t("heading")}
      </h2>
      <fieldset disabled={disabled} className="min-w-0">
        <legend className="mb-3 font-semibold text-ink-900">{t("legend")}</legend>
        <div className="grid gap-3">
          {methods.map((method) => {
            const Icon = ICONS[method];
            const checked = method === value;
            return (
              <label
                key={method}
                className={`flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl border bg-white px-4 py-3 ${
                  checked ? "border-2 border-lagoon-700" : "border-ink-400"
                }`}
              >
                <input
                  type="radio"
                  name="payment-method"
                  value={method}
                  checked={checked}
                  onChange={() => onChange(method)}
                  className="size-5 shrink-0 accent-lagoon-700"
                />
                <Icon aria-hidden="true" className="size-6 shrink-0 text-lagoon-700" strokeWidth={1.75} />
                <span className="min-w-0">
                  <span className="block font-semibold text-ink-900">{t(`methods.${method}`)}</span>
                  <span className="block text-sm text-ink-600">{t(`hints.${method}`)}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
      {value === "card" && (
        // TODO: integrate real card provider call (mount the provider's card element here; it returns the token)
        <div className="flex items-start gap-3 rounded-2xl border border-dashed border-ink-400 bg-white p-4 text-sm text-ink-600">
          <ShieldCheck aria-hidden="true" className="size-5 shrink-0 text-lagoon-700" strokeWidth={1.75} />
          <p>{t("mockCard")}</p>
        </div>
      )}
    </section>
  );
}
