"use client";

import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ButtonLink } from "@/components/ui/Button";
import { STAY_PARAMS } from "@/lib/stay-query";

const KEPT = [...STAY_PARAMS, "region"];

/** "Book direct" opens the search, with the stay the current URL carries (dates, guests, rooms, tier, region). */
export function BookDirectLink({ className }: { className?: string }) {
  const t = useTranslations("common");
  const current = useSearchParams();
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
