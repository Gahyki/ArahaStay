import { useLocale, useTranslations } from "next-intl";
import { formatPrice } from "@/lib/price";

type Props = {
  // Tax-inclusive, in the minor unit of its currency: Japan requires prices shown with tax included.
  amount: number;
  currency: string;
  unit?: "night" | "total";
  size?: "md" | "lg";
};

export function Price({ amount, currency, unit, size = "md" }: Props) {
  const locale = useLocale();
  const t = useTranslations("common.price");
  const note = [t("taxIncluded"), unit === "night" ? t("perNight") : unit === "total" ? t("total") : null]
    .filter(Boolean)
    .join(" · ");
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-2">
      <span
        data-price-amount=""
        className={`font-bold tabular-nums text-ink-900 ${size === "lg" ? "text-2xl" : "text-lg"}`}
      >
        {formatPrice(amount, currency, locale)}
      </span>
      <span className="text-sm text-ink-600">{note}</span>
    </span>
  );
}
