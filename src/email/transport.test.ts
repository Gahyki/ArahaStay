import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BookingEmailMessage } from "./render";
import { DEFAULT_MAIL_DIR, fileTransport, logTransport, mailTransport, sendsEmail } from "./transport";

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
    expect(printed).toContain("email not sent (no mail provider)");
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

  it("keeps the mailbox private: a new directory only this user can enter, files only this user can read", async () => {
    const mailbox = join(dir, "mailbox");
    await fileTransport(mailbox, "x").send(email);
    expect(statSync(mailbox).mode & 0o777).toBe(0o700);
    for (const file of readdirSync(mailbox)) expect(statSync(join(mailbox, file)).mode & 0o777).toBe(0o600);
  });

  it("refuses a mail directory it does not own, or a link to one", async () => {
    const elsewhere = join(dir, "elsewhere");
    mkdirSync(elsewhere);
    symlinkSync(elsewhere, join(dir, "link"));
    await expect(fileTransport(join(dir, "link"), "x").send(email)).rejects.toThrow(/MAIL_DIR/);
    expect(readdirSync(elsewhere)).toEqual([]);
    vi.spyOn(process, "getuid").mockReturnValue((process.getuid?.() ?? 0) + 1);
    await expect(fileTransport(elsewhere, "x").send(email)).rejects.toThrow(/MAIL_DIR/);
    expect(readdirSync(elsewhere)).toEqual([]);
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

  it("tells pages whether an email goes out: not with the log transport", () => {
    expect(sendsEmail({})).toBe(true);
    expect(sendsEmail({ MAIL_TRANSPORT: "file", VERCEL: "1" })).toBe(true);
    expect(sendsEmail({ VERCEL: "1" })).toBe(false);
    expect(sendsEmail({ MAIL_TRANSPORT: "log" })).toBe(false);
  });

  it("refuses an unknown MAIL_TRANSPORT", () => {
    expect(() => mailTransport({ MAIL_TRANSPORT: "smtp" })).toThrow(/MAIL_TRANSPORT/);
  });
});
