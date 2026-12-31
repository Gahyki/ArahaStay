import { CircleAlert, ShieldCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { formatZonedDateTime, freeUntilValues } from "@/lib/hotel-time";
import type { FreeCancellation } from "./cancellation";

/** Whether cancelling is free now (the review, the confirmation): until when, since when it is not, or never. */
export function CancellationState({ free, zone, locale }: { free: FreeCancellation; zone: string; locale: string }) {
  const t = useTranslations("booking.review");
  let text: string;
  if (free.kind === "none") text = t("noFree");
  else if (free.kind === "ended") text = t("freeEnded", { deadline: formatZonedDateTime(free.deadline, zone, locale) });
  else {
    const until = freeUntilValues(free.deadline, zone, locale);
    text = until.key === "freeThrough" ? t("freeThrough", until.values) : t("freeUntil", until.values);
  }
  return (
    <p
      className={`mt-2 flex items-start gap-2 font-semibold ${free.kind === "until" ? "text-lagoon-800" : "text-ink-900"}`}
    >
      {free.kind === "until" ? (
        <ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0" strokeWidth={1.75} />
      ) : (
        <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" strokeWidth={1.75} />
      )}
      <span data-testid="free-until">{text}</span>
    </p>
  );
}
