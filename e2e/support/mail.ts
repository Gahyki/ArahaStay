import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect } from "@playwright/test";
import { e2eMailDir } from "../../playwright.config";

// Reads the emails the E2E server wrote with MAIL_TRANSPORT=file (src/email): one .json per email, written last.

export interface SentEmail {
  from: string;
  to: string;
  subject: string;
  kind: "booking_confirmation" | "booking_cancellation";
  locale: string;
  reference: string;
  bookingId: string | null;
  sentAt: string;
  text: string;
  html: string;
}

export async function readMailbox(dir = e2eMailDir): Promise<SentEmail[]> {
  const files = await readdir(dir).catch(() => [] as string[]);
  const emails = await Promise.all(
    files
      .filter((file) => file.endsWith(".json"))
      .map(async (file) => {
        const base = join(dir, file.slice(0, -".json".length));
        try {
          const record = JSON.parse(await readFile(`${base}.json`, "utf8"));
          const [text, html] = await Promise.all([readFile(`${base}.txt`, "utf8"), readFile(`${base}.html`, "utf8")]);
          return { ...record, text, html } as SentEmail;
        } catch (error) {
          // Another test may remove its own files between the listing and the read.
          if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
          throw error;
        }
      }),
  );
  return emails.filter((email): email is SentEmail => email !== null);
}

// E2E_MAIL_DIR outlives runs and seeded bookings keep their ids, so emails sent before this run never match.
const RUN_STARTED = new Date();

/** Waits for the email after() sends once the response is out; fails if none arrives in time. */
export async function waitForEmail(
  match: { bookingId?: string; reference?: string; kind: SentEmail["kind"] },
  timeout = 20_000,
): Promise<SentEmail> {
  let found: SentEmail | undefined;
  await expect
    .poll(
      async () => {
        found = (await readMailbox()).find(
          (email) =>
            email.kind === match.kind &&
            Date.parse(email.sentAt) >= RUN_STARTED.getTime() &&
            (match.bookingId === undefined || email.bookingId === match.bookingId) &&
            (match.reference === undefined || email.reference === match.reference),
        );
        return Boolean(found);
      },
      { timeout, message: `no ${match.kind} email for ${match.bookingId ?? match.reference}` },
    )
    .toBe(true);
  return found as SentEmail;
}
