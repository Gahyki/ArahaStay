import { createHash, createHmac, randomBytes } from "node:crypto";

// Provider ids are pure functions of the request, so every server instance derives the same ones; their salt is public.
// The provider page's links and the returns it sends are signed with a server secret, as a real provider signs with
// its own: no one else can make a return that pays or cancels an open payment, also knowing its booking id.
const SALT = "arahastay-mock-provider-v1";
const LOCAL_KEY = Symbol.for("arahastay.mockProviderKey");

type Env = Readonly<Record<string, string | undefined>>;

export function digest(...parts: string[]): string {
  return createHash("sha256")
    .update([SALT, ...parts].join("\u0000"))
    .digest("hex");
}

/** `length` decimal digits drawn from a digest, for providers whose ids are numeric. */
export function digits(length: number, ...parts: string[]): string {
  let out = "";
  for (let round = 0; out.length < length; round++) out += BigInt(`0x${digest(String(round), ...parts)}`).toString();
  return out.slice(0, length);
}

/**
 * Derived from HOTEL_CLIENT_KEY_SECRET (required on Vercel), so every instance signs alike. Without it, a random key
 * for this server process (kept on globalThis, so every route of the process shares it).
 */
export function signingKey(env: Env = process.env): Buffer {
  const secret = env.HOTEL_CLIENT_KEY_SECRET;
  if (secret) return createHmac("sha256", secret).update(SALT).digest();
  const store = globalThis as { [LOCAL_KEY]?: Buffer };
  store[LOCAL_KEY] ??= randomBytes(32);
  return store[LOCAL_KEY];
}

export function signature(...parts: string[]): string {
  return createHmac("sha256", signingKey())
    .update(["signature", ...parts].join("\u0000"))
    .digest("hex")
    .slice(0, 32);
}
