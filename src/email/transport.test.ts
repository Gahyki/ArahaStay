import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BookingEmailMessage } from "./render";
import { DEFAULT_MAIL_DIR, fileTransport, logTransport, mailTransport } from "./transport";

const email: BookingEmailMessage = {
  to: "lin.yijun@example.com",
  subject: "Booking confirmed – AB12CD34 | Araha Stay",
  text: "Dear 林怡君, your stay at Near Araha Beach is confirmed. Total ¥46,200.",
  html: "<p>Dear 林怡君</p>",
  meta: { kind: "booking_confirmation", locale: "zh-TW", reference: "AB12CD34", bookingId: "b-1" },
};

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "mail-test-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
  vi.restoreAllMocks();
});

describe("the log transport", () => {
  it("logs kind, locale and reference only: never an address, subject or body", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((level) =>
      vi.spyOn(console, level).mockImplementation(() => {}),
    );
    await logTransport().send(email);
    const printed = spies.flatMap((spy) => spy.mock.calls.flat().map(String)).join("\n");
    expect(printed).toContain("booking_confirmation");
    expect(printed).toContain("zh-TW");
    expect(printed).toContain("AB12CD34");
    for (const secret of [
      "lin.yijun@example.com",
      "@",
      "林",
      "Near Araha Beach",
      "46,200",
      "Booking confirmed",
      "<p>",
    ]) {
      expect(printed).not.toContain(secret);
    }
  });
});

describe("the file transport", () => {
  it("writes the text, the HTML and a JSON record into the mail directory", async () => {
    await fileTransport(dir, "Araha Stay <bookings@example.com>").send(email);
    const files = readdirSync(dir).sort();
    expect(files).toHaveLength(3);
    expect(files.every((file) => file.includes("AB12CD34-booking_confirmation"))).toBe(true);
    const read = (ext: string) => readFileSync(join(dir, files.find((file) => file.endsWith(ext)) ?? ""), "utf8");
    expect(read(".txt")).toBe(email.text);
    expect(read(".html")).toBe(email.html);
    expect(JSON.parse(read(".json"))).toMatchObject({
      from: "Araha Stay <bookings@example.com>",
      to: email.to,
      subject: email.subject,
      kind: "booking_confirmation",
      locale: "zh-TW",
      reference: "AB12CD34",
      bookingId: "b-1",
    });
  });

  it("never overwrites an earlier email", async () => {
    const transport = fileTransport(dir, "x");
    await transport.send(email);
    await transport.send(email);
    expect(readdirSync(dir).filter((file) => file.endsWith(".json"))).toHaveLength(2);
  });
});

describe("mailTransport", () => {
  it("is the file mailbox locally, in MAIL_DIR", async () => {
    await mailTransport({ MAIL_DIR: dir }).send(email);
    expect(readdirSync(dir).some((file) => file.endsWith(".json"))).toBe(true);
  });

  it("defaults MAIL_DIR to arahastay-mail in the OS temp directory", () => {
    expect(DEFAULT_MAIL_DIR).toBe(join(tmpdir(), "arahastay-mail"));
  });

  it("logs on Vercel unless told otherwise, and logs when MAIL_TRANSPORT=log", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    await mailTransport({ VERCEL: "1", MAIL_DIR: dir }).send(email);
    await mailTransport({ MAIL_TRANSPORT: "log", MAIL_DIR: dir }).send(email);
    expect(info).toHaveBeenCalledTimes(2);
    expect(readdirSync(dir)).toEqual([]);
  });

  it("refuses an unknown MAIL_TRANSPORT", () => {
    expect(() => mailTransport({ MAIL_TRANSPORT: "smtp" })).toThrow(/MAIL_TRANSPORT/);
  });
});
