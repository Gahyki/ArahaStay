import type { Locale } from "@gahyki/thehotel";
import type { PaymentAttemptView } from "@gahyki/thehotel/booking";
import { getTranslations } from "next-intl/server";
import { formatZonedDateTime } from "@/lib/hotel-time";
import { formatPrice } from "@/lib/price";
import { isMockMethod } from "@/payments/methods";

type Props = { locale: Locale; timeZone: string; attempts: PaymentAttemptView[] };

export async function PaymentAttempts({ locale, timeZone, attempts }: Props) {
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
              {isMockMethod(attempt.method) ? t(`method.${attempt.method}`) : attempt.method}
            </span>
            <span className="block text-sm text-ink-600">
              {t("booking.requested", { date: formatZonedDateTime(attempt.requestedAt, timeZone, locale) })}
            </span>
          </span>
          <span className="text-right">
            <span className="block font-semibold tabular-nums">
              {formatPrice(attempt.amount, attempt.currency, locale)}
            </span>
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
