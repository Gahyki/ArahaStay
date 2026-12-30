import type { Locale } from "@gahyki/thehotel";
import type { PaymentAttemptView } from "@gahyki/thehotel/booking";
import { formatHotelDateTime } from "@gahyki/thehotel/i18n";
import { getTranslations } from "next-intl/server";
import { formatYen } from "@/lib/price";

export async function PaymentAttempts({ locale, attempts }: { locale: Locale; attempts: PaymentAttemptView[] }) {
  const t = await getTranslations("admin");
  if (attempts.length === 0) return <p className="text-ink-600">{t("booking.noAttempts")}</p>;
  return (
    <ol className="divide-y divide-sand-200">
      {attempts.map((attempt) => (
        <li
          key={`${attempt.operation}-${attempt.attemptNo}`}
          className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3"
        >
          <span className="min-w-0">
            <span className="block font-semibold">
              {t("booking.attempt", {
                operation: t(`booking.operation.${attempt.operation}`),
                number: attempt.attemptNo,
              })}
              {" · "}
              {t(`method.${attempt.method}`)}
            </span>
            <span className="block text-sm text-ink-600">
              {t("booking.requested", { date: formatHotelDateTime(attempt.requestedAt, locale) })}
            </span>
          </span>
          <span className="text-right">
            <span className="block font-semibold tabular-nums">{formatYen(attempt.amountYen, locale)}</span>
            <span className="block text-sm text-ink-600">
              {t(`booking.attemptStatus.${attempt.status}`)}
              {attempt.declineCode || attempt.errorCode ? ` (${attempt.declineCode ?? attempt.errorCode})` : ""}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}
