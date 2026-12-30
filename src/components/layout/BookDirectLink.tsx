"use client";

import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ButtonLink, buttonClass } from "@/components/ui/Button";
import { usePathname } from "@/i18n/navigation";
import type { SearchTarget } from "@/lib/site-mode";
import { STAY_PARAMS } from "@/lib/stay-query";

/**
 * "Book direct" opens `target` (searchTarget: the building's rooms, or the search) with the stay the current URL
 * carries (dates, guests, rooms, tier, and for the search the region). On a property it goes to that property's
 * rooms; on the search itself and in the booking steps it is not shown.
 */
export function BookDirectLink({ target, className }: { target: SearchTarget; className?: string }) {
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
  for (const name of target.path === "/search" ? [...STAY_PARAMS, "region"] : STAY_PARAMS) {
    const value = current.get(name);
    if (value) query.set(name, value);
  }
  return (
    <ButtonLink
      href={`${target.path}${query.size > 0 ? `?${query}` : ""}${target.hash ? `#${target.hash}` : ""}`}
      className={className}
    >
      {t("bookDirect")}
    </ButtonLink>
  );
}
