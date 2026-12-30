import { Check } from "lucide-react";
import { useTranslations } from "next-intl";

export type BookingStep = 1 | 2 | 3;

const STEPS = ["dates", "room", "details"] as const;

/** The three booking steps (dates, room, details and payment). The property page shows it at step 2. */
export function StepIndicator({ current }: { current: BookingStep }) {
  const t = useTranslations("booking.steps");
  return (
    <nav aria-label={t("label")}>
      <ol className="flex items-center gap-2 text-sm sm:gap-3">
        {STEPS.map((step, index) => {
          const number = index + 1;
          const done = number < current;
          const active = number === current;
          return (
            <li
              key={step}
              className="flex min-w-0 items-center gap-2 sm:gap-3"
              aria-current={active ? "step" : undefined}
            >
              {index > 0 && <span aria-hidden="true" className="h-px w-4 shrink-0 bg-ink-400 sm:w-8" />}
              <span
                aria-hidden="true"
                className={`flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                  active
                    ? "bg-lagoon-700 text-white"
                    : done
                      ? "bg-lagoon-50 text-lagoon-800"
                      : "border border-ink-400 bg-white text-ink-600"
                }`}
              >
                {done ? <Check className="size-4" strokeWidth={2.5} /> : number}
              </span>
              <span
                className={`min-w-0 ${active ? "font-semibold text-ink-900" : "sr-only text-ink-600 sm:not-sr-only"}`}
              >
                <span className="sr-only">{t("position", { step: number, total: STEPS.length })}: </span>
                {t(step)}
                {done && <span className="sr-only"> ({t("done")})</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
