import { randomUUID } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { e2eMailDir } from "../../playwright.config";
import { waitForEmail } from "./mail";

// The mailbox outlives runs, and seeded bookings keep their ids from one seed to the next.
test("the mail reader ignores an email an earlier run left behind", async () => {
  test.skip(test.info().project.name !== "desktop", "a file-system check; once per run");
  const bookingId = randomUUID();
  const base = join(e2eMailDir, `earlier-run-${bookingId}`);
  const record = { kind: "booking_confirmation", bookingId, sentAt: new Date(Date.now() - 86_400_000).toISOString() };
  await mkdir(e2eMailDir, { recursive: true, mode: 0o700 });
  await Promise.all([writeFile(`${base}.txt`, "earlier"), writeFile(`${base}.html`, "<p>earlier</p>")]);
  await writeFile(`${base}.json`, JSON.stringify(record));
  try {
    await expect(waitForEmail({ bookingId, kind: "booking_confirmation" }, 1_000)).rejects.toThrow(
      /no booking_confirmation/,
    );
  } finally {
    await Promise.all([".txt", ".html", ".json"].map((ext) => rm(`${base}${ext}`, { force: true })));
  }
});
