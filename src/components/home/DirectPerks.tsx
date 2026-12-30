import { BadgeJapaneseYen, Clock, Headset, type LucideIcon, Sunset } from "lucide-react";
import { useTranslations } from "next-intl";
import { Container } from "@/components/ui/Container";

const PERKS: { key: "bestRate" | "earlyCheckIn" | "lateCheckOut" | "support"; icon: LucideIcon }[] = [
  { key: "bestRate", icon: BadgeJapaneseYen },
  { key: "earlyCheckIn", icon: Clock },
  { key: "lateCheckOut", icon: Sunset },
  { key: "support", icon: Headset },
];

export function DirectPerks() {
  const t = useTranslations("home.perks");
  return (
    <section aria-labelledby="perks-title" className="py-12 md:py-16">
      <Container>
        <h2 id="perks-title" className="text-2xl font-bold text-ink-900 md:text-3xl">
          {t("title")}
        </h2>
        <p className="mt-2 max-w-2xl text-ink-600">{t("intro")}</p>
        <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {PERKS.map(({ key, icon: Icon }) => (
            <li key={key} className="flex gap-4 sm:flex-col sm:gap-3">
              <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-lagoon-50">
                <Icon aria-hidden="true" className="size-6 text-lagoon-700" strokeWidth={1.75} />
              </span>
              <div>
                <h3 className="font-bold text-ink-900">{t(`${key}.title`)}</h3>
                <p className="mt-1 text-ink-600">{t(`${key}.body`)}</p>
              </div>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
