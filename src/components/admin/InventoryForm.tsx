import type { IsoDate, Locale } from "@gahyki/thehotel";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/Button";
import { fieldClass, labelClass } from "./fields";

type Props = {
  locale: Locale;
  action: (form: FormData) => Promise<void>;
  propertyId: string;
  roomTypeId: string;
  month: string;
  from: IsoDate;
  last: IsoDate;
};

const SALES = ["keep", "stop", "open"] as const;

// Sets rooms for sale and stop-sell for a range of nights (TheHotel's setInventory), for one or every room type.
export async function InventoryForm({ locale, action, propertyId, roomTypeId, month, from, last }: Props) {
  const t = await getTranslations("admin.inventory.set");
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="propertyId" value={propertyId} />
      <input type="hidden" name="roomTypeId" value={roomTypeId} />
      <input type="hidden" name="month" value={month} />
      <label className={labelClass}>
        {t("from")}
        <input type="date" name="from" required defaultValue={from} className={fieldClass} />
      </label>
      <label className={labelClass}>
        {t("to")}
        <input type="date" name="last" required defaultValue={last} className={fieldClass} />
      </label>
      <label className={labelClass}>
        {t("total")}
        <input type="number" name="total" min={0} max={10000} inputMode="numeric" className={fieldClass} />
        <span className="font-normal">{t("totalHint")}</span>
      </label>
      <fieldset className="flex flex-col gap-1">
        <legend className="text-sm font-semibold text-ink-600">{t("sales")}</legend>
        {SALES.map((value) => (
          <label key={value} className="flex min-h-11 items-center gap-3 text-base">
            <input
              type="radio"
              name="sales"
              value={value}
              defaultChecked={value === "keep"}
              className="size-5 accent-lagoon-700"
            />
            {t(value)}
          </label>
        ))}
      </fieldset>
      <label className="flex min-h-11 items-center gap-3 text-base sm:col-span-2">
        <input type="checkbox" name="every" value="1" className="size-5 accent-lagoon-700" />
        {t("everyRoomType")}
      </label>
      <div className="sm:col-span-2">
        <Button type="submit">{t("save")}</Button>
      </div>
    </form>
  );
}
