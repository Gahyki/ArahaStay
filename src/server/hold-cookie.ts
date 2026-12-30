import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { isId } from "@/lib/ids";

// The holds this browser created, so only it can open the confirmation page of a booking made from them. Each id
// carries an HMAC, so a browser cannot add a hold it only knows the id of.
export const HOLD_COOKIE = "arahastay_holds";
export const HOLD_COOKIE_MAX_AGE = 60 * 60 * 24;
const KEEP = 5;
const LOCAL_KEY = Symbol.for("arahastay.holdCookieKey");

type Env = Readonly<Record<string, string | undefined>>;

/**
 * Derived from HOTEL_CLIENT_KEY_SECRET (required on Vercel). Without it, a random key for this server process
 * (kept on globalThis, so every route of the process shares it): its cookies end when the process does.
 */
export function holdCookieKey(env: Env = process.env): Buffer {
  const secret = env.HOTEL_CLIENT_KEY_SECRET;
  if (secret) return createHmac("sha256", secret).update(HOLD_COOKIE).digest();
  const store = globalThis as { [LOCAL_KEY]?: Buffer };
  store[LOCAL_KEY] ??= randomBytes(32);
  return store[LOCAL_KEY];
}

const tagOf = (holdId: string, key: Buffer) => createHmac("sha256", key).update(holdId).digest("base64url");

function verifiedId(entry: string, key: Buffer): string | null {
  const [holdId, tag, ...rest] = entry.split("~");
  if (rest.length > 0 || !isId(holdId) || !tag) return null;
  const expected = Buffer.from(tagOf(holdId, key));
  const given = Buffer.from(tag);
  return given.length === expected.length && timingSafeEqual(given, expected) ? holdId : null;
}

/** The hold ids this server signed; anything else in the cookie is dropped. */
export function readHoldIds(value: string | undefined, key: Buffer = holdCookieKey()): string[] {
  return (value ?? "").split(".").flatMap((entry) => verifiedId(entry, key) ?? []);
}

// The newest id last; at most the last five.
export function withHoldId(value: string | undefined, holdId: string, key: Buffer = holdCookieKey()): string {
  if (!isId(holdId)) throw new Error("Not a hold id");
  const ids = readHoldIds(value, key).filter((id) => id !== holdId);
  return [...ids, holdId]
    .slice(-KEEP)
    .map((id) => `${id}~${tagOf(id, key)}`)
    .join(".");
}

export function holdCookieOptions(request: Request) {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: new URL(request.url).protocol === "https:" || request.headers.get("x-forwarded-proto") === "https",
    path: "/",
    maxAge: HOLD_COOKIE_MAX_AGE,
  } as const;
}
