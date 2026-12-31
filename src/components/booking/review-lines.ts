import type { LocalizedText } from "@gahyki/thehotel/client";
import type { PriceQuote } from "@gahyki/thehotel/pricing";

export type ReviewLine =
  | { kind: "rooms"; nights: number; rooms: number; unitAmount: number; amount: number }
  | { kind: "fee"; code: string; name: LocalizedText | null; quantity: number; unitAmount: number; amount: number }
  /** included: the tax is part of the lines above (the building's prices include it), not added to them. */
  | { kind: "tax"; name: LocalizedText; basisPoints: number; included: boolean; amount: number };

/**
 * The quote as the review shows it: room nights grouped by nightly rate (in order of first night), then each fee,
 * then the tax. Amounts are the quote's own: the rooms and fees add up to quote.total, with the tax as well when the
 * prices leave it out.
 */
export function reviewLines(quote: PriceQuote): ReviewLine[] {
  const rooms: Extract<ReviewLine, { kind: "rooms" }>[] = [];
  const rest: ReviewLine[] = [];
  for (const line of quote.lines) {
    if (line.kind === "room_night") {
      const group = rooms.find((room) => room.unitAmount === line.unitAmount && room.rooms === line.quantity);
      if (group) {
        group.nights += 1;
        group.amount += line.amount;
      } else {
        rooms.push({
          kind: "rooms",
          nights: 1,
          rooms: line.quantity,
          unitAmount: line.unitAmount,
          amount: line.amount,
        });
      }
    } else if (line.kind === "fee") {
      rest.push({
        kind: "fee",
        code: line.code,
        name: line.name,
        quantity: line.quantity,
        unitAmount: line.unitAmount,
        amount: line.amount,
      });
    } else {
      rest.push({
        kind: "tax",
        name: line.name ?? quote.taxName,
        basisPoints: quote.taxBasisPoints,
        included: quote.taxIncluded,
        amount: line.amount,
      });
    }
  }
  return [...rooms, ...rest.filter((line) => line.kind === "fee"), ...rest.filter((line) => line.kind === "tax")];
}

/** "10" for 1000 basis points, "8" for 800. */
export function taxPercent(basisPoints: number): string {
  return String(basisPoints / 100);
}
