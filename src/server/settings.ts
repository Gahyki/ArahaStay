import { type HotelSettings, MIN_CLIENT_KEY_SECRET_LENGTH } from "@gahyki/thehotel";
import { hotelI18nSettings } from "@/i18n/hotel";
import { formatPropertyAddress } from "@/lib/address";
import { GUEST_NAMES } from "@/lib/names";
import { PAYMENT_METHODS } from "@/payments/methods";

type Env = Readonly<Record<string, string | undefined>>;

// Vercel overwrites X-Forwarded-For and X-Real-IP with the client's address, so a client cannot set them.
export const VERCEL_CLIENT_IP_HEADER = "x-real-ip";

// .env.example's placeholder is public: it would let anyone sign the hold cookie.
const PLACEHOLDER = /^development-only/;

// The label says only "Only 1 left" (docs/ui.md). TheHotel marks an offer scarce only once some of its rooms are taken.
export const SCARCITY_THRESHOLD = 1;

/**
 * What the site tells TheHotel about itself whatever the environment: its languages, payment methods, the name parts
 * guests give and how its addresses read. Tests build their deps with it.
 */
export const SITE_SETTINGS = {
  i18n: hotelI18nSettings,
  paymentMethods: PAYMENT_METHODS,
  guestNames: GUEST_NAMES,
  formatPropertyAddress,
  scarcityThreshold: SCARCITY_THRESHOLD,
} satisfies Partial<HotelSettings>;

export function hotelSettings(env: Env = process.env): Partial<HotelSettings> {
  const settings: Partial<HotelSettings> = {
    ...SITE_SETTINGS,
    clientIpHeader: env.VERCEL ? VERCEL_CLIENT_IP_HEADER : null,
    clientKeySecret: env.HOTEL_CLIENT_KEY_SECRET || null,
  };
  const secret = settings.clientKeySecret ?? "";
  if (settings.clientIpHeader && (secret.length < MIN_CLIENT_KEY_SECRET_LENGTH || PLACEHOLDER.test(secret))) {
    throw new Error(
      `HOTEL_CLIENT_KEY_SECRET must be set to ${MIN_CLIENT_KEY_SECRET_LENGTH} or more random characters, not the placeholder`,
    );
  }
  // A test hook: deployments always keep TheHotel's hold length.
  if (env.HOTEL_HOLD_MINUTES && !env.VERCEL) settings.holdMinutes = holdMinutes(env.HOTEL_HOLD_MINUTES);
  return settings;
}

function holdMinutes(value: string): number {
  const minutes = Number(value);
  if (!/^\d+$/.test(value) || minutes < 1 || minutes > 60) {
    throw new Error("HOTEL_HOLD_MINUTES must be a whole number from 1 to 60");
  }
  return minutes;
}
