import { randomUUID } from "node:crypto";
import { lstat, mkdir, rename, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { MailTransport, OutgoingEmail } from "@gahyki/thehotel/outbox";
import type { BookingEmailMeta } from "./render";

type Env = Readonly<Record<string, string | undefined>>;

export const DEFAULT_MAIL_DIR = join(tmpdir(), "arahastay-mail");
const DEFAULT_FROM = "Araha Stay <bookings@example.com>";

const metaOf = (email: OutgoingEmail): Partial<BookingEmailMeta> => (email as { meta?: BookingEmailMeta }).meta ?? {};

/** Emails hold guests' names and stays: a new directory only this user can enter, never one someone else made. */
async function privateDirectory(dir: string): Promise<void> {
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const stats = await lstat(dir);
  const uid = process.getuid?.();
  if (!stats.isDirectory() || (uid !== undefined && stats.uid !== uid)) {
    throw new Error("MAIL_DIR must be a directory this user owns");
  }
}

/** A local mailbox: each email as .txt, .html and .json; the .json is written last, so a reader never sees half. */
export function fileTransport(dir: string, from: string): MailTransport {
  const mode = 0o600;
  return {
    async send(email) {
      const meta = metaOf(email);
      await privateDirectory(dir);
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const base = join(
        dir,
        `${stamp}-${meta.reference ?? "message"}-${meta.kind ?? "email"}-${randomUUID().slice(0, 8)}`,
      );
      await writeFile(`${base}.txt`, email.text, { mode });
      if (email.html) await writeFile(`${base}.html`, email.html, { mode });
      const record = { from, to: email.to, subject: email.subject, ...meta, sentAt: new Date().toISOString() };
      await writeFile(`${base}.json.tmp`, JSON.stringify(record, null, 2), { mode });
      await rename(`${base}.json.tmp`, `${base}.json`);
    },
  };
}

/**
 * For deployments until a provider is set up: nothing is sent, and TheHotel still marks the message sent. Logs the
 * message, never an address, a subject or a body.
 */
export function logTransport(): MailTransport {
  return {
    async send(email) {
      const { kind, locale, reference } = metaOf(email);
      // TODO: integrate real email provider (send from MAIL_FROM to email.to with the subject, text and HTML)
      console.info(
        `email not sent (no mail provider): ${kind ?? "unknown"} ${locale ?? "unknown"} ${reference ?? "unknown"}`,
      );
    },
  };
}

const modeOf = (env: Env) => env.MAIL_TRANSPORT || (env.VERCEL ? "log" : "file");

/** MAIL_TRANSPORT: "file" (MAIL_DIR) or "log"; unset, "log" on Vercel and "file" everywhere else. */
export function mailTransport(env: Env = process.env): MailTransport {
  const mode = modeOf(env);
  if (mode === "file") return fileTransport(env.MAIL_DIR || DEFAULT_MAIL_DIR, env.MAIL_FROM || DEFAULT_FROM);
  if (mode === "log") return logTransport();
  throw new Error('MAIL_TRANSPORT must be "file" or "log"');
}

/** False with the log transport: pages must not tell guests an email is on its way. */
export function sendsEmail(env: Env = process.env): boolean {
  return modeOf(env) !== "log";
}
