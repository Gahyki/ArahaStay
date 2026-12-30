import { describe, expect, it } from "vitest";
import { MAX_BODY_BYTES, peekJsonObject } from "./json-body";

const ENDPOINT = "http://127.0.0.1:3000/api/hotel/holds";
const post = (body: BodyInit, headers: Record<string, string> = {}) =>
  new Request(ENDPOINT, { method: "POST", body, headers, duplex: "half" } as RequestInit);

/** A JSON object of exactly `bytes` bytes. */
const objectOf = (bytes: number) => `{"pad":"${"x".repeat(bytes - 10)}"}`;

/** A body sent in 16 KiB chunks with no content-length, counting what was pulled from it. */
function streamed(total: number) {
  const pulled = { bytes: 0 };
  const chunk = new TextEncoder().encode("x".repeat(16 * 1024));
  const stream = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        if (pulled.bytes >= total) return controller.close();
        pulled.bytes += chunk.byteLength;
        controller.enqueue(chunk);
      },
    },
    // Pulled only when read.
    { highWaterMark: 0 },
  );
  return { stream, pulled };
}

describe("peekJsonObject", () => {
  it("reads a JSON object and leaves the body for TheHotel", async () => {
    const request = post('{"ratePlanId":"a","adults":2}');
    expect(await peekJsonObject(request)).toEqual({ ratePlanId: "a", adults: 2 });
    expect(await request.json()).toEqual({ ratePlanId: "a", adults: 2 });
  });

  it("is null for anything but a JSON object", async () => {
    for (const body of ["[1]", "null", "2", "", "{", '"text"'])
      expect(await peekJsonObject(post(body)), body).toBeNull();
    expect(await peekJsonObject(new Request(ENDPOINT, { method: "POST" }))).toBeNull();
    expect(await peekJsonObject(post(new Uint8Array([0x7b, 0x22, 0xff, 0x22, 0x3a, 0x31, 0x7d])))).toBeNull();
  });

  it("reads up to TheHotel's 64 KiB and no more", async () => {
    expect(MAX_BODY_BYTES).toBe(64 * 1024);
    expect(await peekJsonObject(post(objectOf(MAX_BODY_BYTES)))).toMatchObject({ pad: expect.any(String) });
    const declared = { "content-length": String(MAX_BODY_BYTES) };
    expect(await peekJsonObject(post(objectOf(MAX_BODY_BYTES), declared))).toMatchObject({ pad: expect.any(String) });
    expect(await peekJsonObject(post(objectOf(MAX_BODY_BYTES + 1)))).toBeNull();
  });

  it("does not read a body declared larger than that", async () => {
    const { stream, pulled } = streamed(200 * 1024 * 1024);
    const request = post(stream, { "content-length": String(MAX_BODY_BYTES + 1) });
    expect(await peekJsonObject(request)).toBeNull();
    expect(pulled.bytes).toBe(0);
  });

  it("stops at the limit when the size is not declared, and TheHotel can still read and refuse the body", async () => {
    const { stream, pulled } = streamed(200 * 1024 * 1024);
    const request = post(stream);
    expect(await peekJsonObject(request)).toBeNull();
    // Pulled a chunk or two past the limit (the clone's tee reads ahead), never to the end.
    expect(pulled.bytes).toBeGreaterThan(MAX_BODY_BYTES);
    expect(pulled.bytes).toBeLessThanOrEqual(MAX_BODY_BYTES + 2 * 16 * 1024);
    const reader = request.body?.getReader();
    const { value } = (await reader?.read()) ?? {};
    expect(value?.byteLength).toBe(16 * 1024);
    await reader?.cancel();
  });
});
