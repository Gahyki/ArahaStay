import { isId } from "@/lib/ids";

// The holds this browser created, so only it can open the confirmation page of a booking made from them.
export const HOLD_COOKIE = "arahastay_holds";
export const HOLD_COOKIE_MAX_AGE = 60 * 60 * 24;
const KEEP = 5;

export function readHoldIds(value: string | undefined): string[] {
  return (value ?? "").split(".").filter(isId);
}

// The newest id last; at most the last five.
export function withHoldId(value: string | undefined, holdId: string): string {
  if (!isId(holdId)) throw new Error("Not a hold id");
  const ids = readHoldIds(value).filter((id) => id !== holdId);
  return [...ids, holdId].slice(-KEEP).join(".");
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
