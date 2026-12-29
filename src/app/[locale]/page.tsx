import { useTranslations } from "next-intl";
import { HeroLayout } from "@/components/hero/HeroLayout";
import { SlotPlaceholder } from "@/components/hero/SlotPlaceholder";
import { Button } from "@/components/ui/Button";
import { photos } from "@/lib/photos";

// Placeholder: the home section fills the date picker and social proof slots.
export default function HomePage() {
  const t = useTranslations("home.hero");
  const alt = useTranslations("photos");
  return (
    <HeroLayout
      photo={photos.arahaBeach}
      alt={alt("arahaBeach")}
      title={t("title")}
      subtitle={t("subtitle")}
      datePicker={<SlotPlaceholder />}
      cta={
        <Button size="lg" className="w-full md:w-auto" disabled>
          {t("checkAvailability")}
        </Button>
      }
      socialProof={<SlotPlaceholder lines={2} />}
    />
  );
}
