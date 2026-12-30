import { createHash } from "node:crypto";

// Provider ids and signatures are pure functions of the request, so every server instance derives the same ones.
// Real providers sign with their own secret keys. This salt is public, so it only makes casual edits of the mock's
// links and returns fail; what protects a booking is that a return must match its attempt's session and amount.
const SALT = "arahastay-mock-provider-v1";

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

export function signature(...parts: string[]): string {
  return digest("signature", ...parts).slice(0, 32);
}
