"use client";

import { Check, Globe } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useId } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { type Locale, localeNames, routing } from "@/i18n/routing";

type Props = {
  placement: "header" | "bottom";
  // Beside a page's action in the phone bar: below 400 px the total needs the room, so the globe alone.
  compact?: boolean;
};

// A native popover: light-dismiss and keyboard handling come from the browser.
const panels: Record<Props["placement"], string> = {
  header: "fixed inset-auto top-16 right-4 m-0 w-60",
  bottom:
    "fixed inset-x-0 top-auto bottom-0 m-0 w-full max-w-none rounded-b-none pb-[calc(1rem+env(safe-area-inset-bottom))]",
};

export function LocaleSwitcher({ placement, compact = false }: Props) {
  const locale = useLocale() as Locale;
  const pathname = usePathname();
  const query = Object.fromEntries(useSearchParams());
  const t = useTranslations("common.language");
  const id = useId();

  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        aria-label={t("current", { name: localeNames[locale] })}
        className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full px-3 text-sm tracking-wide text-ink-900 transition-colors hover:bg-sand-100"
      >
        <Globe aria-hidden="true" className="size-4 text-lagoon-700" strokeWidth={1.5} />
        {/* The button's label still names the language. */}
        <span lang={locale} className={compact ? "max-[25rem]:sr-only" : undefined}>
          {localeNames[locale]}
        </span>
      </button>
      <div
        id={id}
        popover="auto"
        className={`rounded-2xl border border-sand-200 bg-white p-2 text-ink-900 shadow-lift backdrop:bg-ink-900/30 ${panels[placement]}`}
      >
        <p className="eyebrow px-3 py-2 text-ink-600">{t("label")}</p>
        <ul>
          {routing.locales.map((option) => (
            <li key={option}>
              <Link
                href={{ pathname, query }}
                locale={option}
                lang={option}
                hrefLang={option}
                aria-current={option === locale ? "true" : undefined}
                onClick={() => document.getElementById(id)?.hidePopover()}
                className="flex min-h-12 items-center justify-between gap-3 rounded-xl px-3 text-base hover:bg-sand-100"
              >
                {localeNames[option]}
                {option === locale && (
                  <Check aria-hidden="true" className="size-4 text-lagoon-700" strokeWidth={1.75} />
                )}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
