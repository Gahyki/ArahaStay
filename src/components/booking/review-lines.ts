import type { LocalizedText } from "@gahyki/thehotel/client";
import type { PriceQuote } from "@gahyki/thehotel/pricing";

export type ReviewLine =
  | { kind: "rooms"; nights: number; rooms: number; unitYen: number; amountYen: number }
  | { kind: "fee"; code: string; name: LocalizedText | null; quantity: number; unitYen: number; amountYen: number }
  | { kind: "tax"; basisPoints: number; amountYen: number };

/**
 * The quote as the review shows it: room nights grouped by nightly rate (in order of first night), then each fee,
 * then consumption tax. Amounts are the quote's own, so they add up to quote.totalYen.
 */
export function reviewLines(quote: PriceQuote): ReviewLine[] {
  const rooms: Extract<ReviewLine, { kind: "rooms" }>[] = [];
  const rest: ReviewLine[] = [];
  for (const line of quote.lines) {
    if (line.kind === "room_night") {
      const group = rooms.find((room) => room.unitYen === line.unitYen && room.rooms === line.quantity);
      if (group) {
        group.nights += 1;
        group.amountYen += line.amountYen;
      } else {
        rooms.push({
          kind: "rooms",
          nights: 1,
          rooms: line.quantity,
          unitYen: line.unitYen,
          amountYen: line.amountYen,
        });
      }
    } else if (line.kind === "fee") {
      rest.push({
        kind: "fee",
        code: line.code,
        name: line.name,
        quantity: line.quantity,
        unitYen: line.unitYen,
        amountYen: line.amountYen,
      });
    } else {
      rest.push({ kind: "tax", basisPoints: quote.taxBasisPoints, amountYen: line.amountYen });
    }
  }
  return [...rooms, ...rest.filter((line) => line.kind === "fee"), ...rest.filter((line) => line.kind === "tax")];
}

export function sumLines(lines: readonly ReviewLine[]): number {
  return lines.reduce((sum, line) => sum + line.amountYen, 0);
}

/** "10" for 1000 basis points, "8" for 800. */
export function taxPercent(basisPoints: number): string {
  return String(basisPoints / 100);
}
