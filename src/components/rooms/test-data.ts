// Builders for the view-model tests: TheHotel's views with only what each test changes spelled out.
import { readFileSync } from "node:fs";
import type { IsoDate, LocalizedText, PolicySnapshot, TierKind } from "@gahyki/thehotel";
import type { PriceQuote } from "@gahyki/thehotel/pricing";
import type { RatePlanOffer, RoomOffer, RoomTypeView, TierView } from "@gahyki/thehotel/search";
import { createTranslator } from "next-intl";
import type { Locale } from "@/i18n/routing";
import type { StaysTranslator } from "./translator";

export function staysT(locale: Locale = "en"): StaysTranslator {
  const stays = JSON.parse(readFileSync(`messages/${locale}/stays.json`, "utf8"));
  return createTranslator({ locale, messages: { stays } as never, namespace: "stays" as never }) as never;
}

export const text = (en: string, ja = en): LocalizedText => ({ en, ja, "zh-CN": en, "zh-TW": en, ko: en });

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

// A ladder like the real building's (three suites) over two lower classes, top first.
const TIERS = {
  royal: { rank: 0, kind: "suite", name: "Royal Family Suite", ja: "ロイヤルファミリースイート" },
  suite: { rank: 1, kind: "suite", name: "Family Suite", ja: "ファミリースイート" },
  deluxe: { rank: 2, kind: "deluxe", name: "Deluxe Twin", ja: "デラックスツイン" },
  superior: { rank: 3, kind: "superior", name: "Superior Double", ja: "スーペリアダブル" },
  standard: { rank: 4, kind: "standard", name: "Standard Twin", ja: "スタンダードツイン" },
} as const satisfies Record<string, { rank: number; kind: TierKind; name: string; ja: string }>;

export type TierCode = keyof typeof TIERS;

export function tier(code: TierCode): TierView {
  const { rank, kind, name, ja } = TIERS[code];
  return { id: uuid(100 + rank), kind, rank, code, name: text(name, ja) };
}

let next = 1;

export function roomType(code: TierCode, overrides: Partial<RoomTypeView> = {}): RoomTypeView {
  const n = next++;
  const view = tier(code);
  return {
    id: uuid(n),
    code: `${code}_room`,
    name: view.name,
    description: text(`A ${view.name.en} room`),
    tier: view,
    maxGuests: 2,
    sizeSqm: 30,
    beds: { king: 0, queen: 0, double: 0, single: 2, sofa: 0 },
    amenities: [],
    photos: [],
    ...overrides,
  };
}

/** Check-in 2027-01-10 at 15:00 in Tokyo; free until 48 h before, then 50% until 24 h before. */
export const CHECK_IN_AT = "2027-01-10T06:00:00.000Z";

export function policy(refundable: boolean): PolicySnapshot {
  return {
    version: 1,
    refundable,
    policyCode: refundable ? "standard" : null,
    rules: refundable
      ? [
          { hoursBeforeCheckIn: 48, chargeBasisPoints: 0 },
          { hoursBeforeCheckIn: 24, chargeBasisPoints: 5000 },
        ]
      : [],
    timezone: "Asia/Tokyo",
    checkIn: "2027-01-10" as IsoDate,
    checkInTime: "15:00",
    checkInAt: CHECK_IN_AT,
  };
}

/** A yen total, as the building's prices are, with a ¥3,000 cleaning fee and 10% consumption tax inside it. */
export function quote(total: number, nights = 2, rooms = 1): PriceQuote {
  const fees = 3_000;
  const taxAmount = Math.floor(total / 11);
  return {
    version: 2,
    currency: "JPY",
    nights,
    rooms,
    lines: [],
    roomSubtotal: total - fees,
    feeTotal: fees,
    taxableAmount: total,
    taxAmount,
    total,
    taxName: text("Consumption tax", "消費税"),
    taxBasisPoints: 1000,
    taxIncluded: true,
    taxRounding: "floor",
  };
}

export function ratePlan(refundable: boolean, total: number, overrides: Partial<RatePlanOffer> = {}): RatePlanOffer {
  return {
    ratePlanId: uuid(next++),
    code: refundable ? "flex" : "nonref",
    name: refundable ? text("Flexible", "フレキシブル") : text("Non-refundable", "返金不可"),
    refundable,
    quote: quote(total),
    policy: policy(refundable),
    ...overrides,
  };
}

export function offer(room: RoomTypeView, overrides: Partial<RoomOffer> = {}): RoomOffer {
  return {
    roomTypeId: room.id,
    code: room.code,
    name: room.name,
    tier: room.tier,
    maxGuests: room.maxGuests,
    availableRooms: 3,
    scarce: false,
    ratePlans: [ratePlan(false, 74_580), ratePlan(true, 82_500)],
    ...overrides,
  };
}
