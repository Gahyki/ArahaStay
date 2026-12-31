// TheHotel's limit (readJsonObject): it refuses a larger body and reads no further.
export const MAX_BODY_BYTES = 64 * 1024;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * The request's JSON object body, read from a clone so TheHotel can still read it, or null when it is not one or is
 * larger than TheHotel accepts (then TheHotel answers). Never reads past the limit.
 */
export async function peekJsonObject(request: Request): Promise<Record<string, unknown> | null> {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return null;
  const reader = request.clone().body?.getReader();
  if (!reader) return null;
  try {
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        // Not awaited: a clone's cancel settles only once the request's own body is cancelled or read too.
        reader.cancel().catch(() => undefined);
        return null;
      }
      chunks.push(value);
    }
    const body: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)));
    return isObject(body) ? body : null;
  } catch {
    return null;
  }
}
