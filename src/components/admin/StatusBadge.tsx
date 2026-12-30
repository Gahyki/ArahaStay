import type { BookingStatus } from "@gahyki/thehotel";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/Badge";

const ACTIVE: readonly BookingStatus[] = ["confirmed", "checked_in"];

export function StatusBadge({ status }: { status: BookingStatus }) {
  const t = useTranslations("admin.status");
  return <Badge tone={ACTIVE.includes(status) ? "lagoon" : "sand"}>{t(status)}</Badge>;
}
