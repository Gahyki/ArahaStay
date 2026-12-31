import { formatAddress, type PostalAddress } from "@gahyki/thehotel/client";

/** Japanese order, largest unit first, the postal code apart: 〒904-0117 / 沖縄県中頭郡北谷町北前1丁目12-1 (building). */
export function japaneseAddress(address: PostalAddress): { postalCode: string | null; place: string } {
  const { postalCode, administrativeArea, locality, addressLine1, addressLine2 } = address;
  return {
    postalCode: postalCode ? `〒${postalCode}` : null,
    place: `${administrativeArea ?? ""}${locality ?? ""}${addressLine1}${addressLine2 ? ` ${addressLine2}` : ""}`,
  };
}

/**
 * The address on one line for a language the building has no form of (TheHotel's settings.formatPropertyAddress, for
 * emails): a Japanese address as Japan writes it, "〒904-0117 沖縄県中頭郡北谷町北前1丁目12-1"; any other in TheHotel's
 * neutral order.
 */
export function formatPropertyAddress(address: PostalAddress, locale: string): string {
  if (address.countryCode !== "JP") return formatAddress(address, { locale });
  const { postalCode, place } = japaneseAddress(address);
  return postalCode ? `${postalCode} ${place}` : place;
}
