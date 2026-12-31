import { ChevronRight, Crown } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/Badge";
import { Words } from "@/components/ui/Words";
import type { TierStep } from "./property-view";

// Best first: the top tier on top, labelled, then down the ladder. Each step jumps to its rooms.
export function TierLadder({ tiers }: { tiers: TierStep[] }) {
  const t = useTranslations("stays.tiers");
  const locale = useLocale();
  return (
    <ol className="divide-y divide-sand-200 overflow-hidden rounded-2xl border border-sand-200 bg-white">
      {tiers.map((tier, index) => {
        const content = (
          <>
            <span
              aria-hidden="true"
              className={`inline-flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${tier.top ? "bg-lagoon-700 text-white" : "bg-sand-100 text-sand-700"}`}
            >
              {tier.top ? <Crown className="size-4" strokeWidth={2} /> : index + 1}
            </span>
            {/* The badge under the name, so the longest tier name still fits the side column on one line. */}
            <span className="min-w-0 flex-1">
              <span className="phrase block font-semibold">
                <Words text={tier.name} locale={locale} />
              </span>
              {tier.top && <Badge>{t("top")}</Badge>}
            </span>
          </>
        );
        return (
          <li key={tier.code} data-tier={tier.code}>
            {tier.href ? (
              <a href={tier.href} className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-sand-50">
                {content}
                <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-ink-600" />
              </a>
            ) : (
              <div className="flex min-h-14 items-center gap-3 px-4 py-2">{content}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
