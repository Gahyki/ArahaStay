"use client";

import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ButtonLink, buttonClass } from "@/components/ui/Button";
import { usePathname } from "@/i18n/navigation";
import { STAY_PARAMS } from "@/lib/stay-query";

const KEPT = [...STAY_PARAMS, "region"];

/**
 * "Book direct" opens the search, with the stay the current URL carries (dates, guests, rooms, tier, region). On a
 * property it goes to that property's rooms; on the search itself and in the booking steps it is not shown.
 */
export function BookDirectLink({ className }: { className?: string }) {
  const t = useTranslations("common");
  const pathname = usePathname();
  const current = useSearchParams();
  if (pathname === "/search" || pathname.startsWith("/book/")) return null;
  if (pathname.startsWith("/stays/")) {
    return (
      <a href="#rooms" className={buttonClass("primary", "md", className)}>
        {t("bookDirect")}
      </a>
    );
  }
  const query = new URLSearchParams();
  for (const name of KEPT) {
    const value = current.get(name);
    if (value) query.set(name, value);
  }
  return (
    <ButtonLink href={query.size > 0 ? `/search?${query}` : "/search"} className={className}>
      {t("bookDirect")}
    </ButtonLink>
  );
}
