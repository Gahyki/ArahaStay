import type { Locale } from "@gahyki/thehotel/client";
import type { TierView } from "@gahyki/thehotel/search";
import { localize } from "@/i18n/hotel";
import type { TierChoice } from "./SearchForm";

/** A building's ladder for the tier field: top first, each tier by its own name and its id. */
export function tierChoices(tiers: readonly TierView[], locale: Locale): TierChoice[] {
  return [...tiers].sort((a, b) => a.rank - b.rank).map((tier) => ({ id: tier.id, name: localize(tier.name, locale) }));
}
