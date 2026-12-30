import { type HotelSettings, MIN_CLIENT_KEY_SECRET_LENGTH } from "@gahyki/thehotel";

type Env = Readonly<Record<string, string | undefined>>;

// Vercel overwrites X-Forwarded-For and X-Real-IP with the client's address, so a client cannot set them.
export const VERCEL_CLIENT_IP_HEADER = "x-real-ip";

export function hotelSettings(env: Env = process.env): Partial<HotelSettings> {
  const settings: Partial<HotelSettings> = {
    clientIpHeader: env.VERCEL ? VERCEL_CLIENT_IP_HEADER : null,
    clientKeySecret: env.HOTEL_CLIENT_KEY_SECRET || null,
  };
  if (settings.clientIpHeader && (settings.clientKeySecret ?? "").length < MIN_CLIENT_KEY_SECRET_LENGTH) {
    throw new Error(`HOTEL_CLIENT_KEY_SECRET must be set to ${MIN_CLIENT_KEY_SECRET_LENGTH} or more characters`);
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
