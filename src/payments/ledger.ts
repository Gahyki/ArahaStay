import { createHash, randomUUID } from "node:crypto";
import { link, lstat, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type ForcedOutcome, parseForce } from "./force";

// The mock provider's own records. Everything it can derive (references, amounts, a guest's approval on its
// page) comes from the request, the provider reference and the return query TheHotel stores on the attempt.
// Only a forced outcome (development only, see force.ts) is written down, on disk and keyed by the idempotency
// key, so a replay or a retrieve in any server process answers the same. Nothing lives only in memory.

export interface Ledger {
  /** The outcome recorded for the key; records `outcome` when there is none. `fresh`: this call recorded it. */
  claim(key: string, outcome: ForcedOutcome | null): Promise<{ outcome: ForcedOutcome; fresh: boolean } | null>;
  read(key: string): Promise<ForcedOutcome | null>;
}

export const DEFAULT_LEDGER_DIR = join(tmpdir(), "arahastay-mock-payments");

/** The shared temp folder could be made first by another user: use only a directory this user owns (mode 0700). */
async function privateDirectory(dir: string): Promise<void> {
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const stats = await lstat(dir);
  const uid = process.getuid?.();
  if (!stats.isDirectory() || (uid !== undefined && stats.uid !== uid)) {
    throw new Error("The mock payment ledger must be a directory this user owns");
  }
}

export function fileLedger(dir: string = DEFAULT_LEDGER_DIR): Ledger {
  const file = (key: string) => join(dir, `${createHash("sha256").update(key).digest("hex")}.json`);

  async function read(key: string): Promise<ForcedOutcome | null> {
    await privateDirectory(dir);
    try {
      const record = JSON.parse(await readFile(file(key), "utf8")) as { outcome?: string };
      return parseForce(record.outcome);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  return {
    read,
    async claim(key, outcome) {
      const known = await read(key);
      if (known || !outcome) return known ? { outcome: known, fresh: false } : null;
      const draft = `${file(key)}.${randomUUID()}.tmp`;
      await writeFile(draft, JSON.stringify({ outcome }));
      try {
        // link() never replaces a file: the first writer wins across processes, and readers never see half a record.
        await link(draft, file(key));
        return { outcome, fresh: true };
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
        const winner = await read(key);
        return winner ? { outcome: winner, fresh: false } : null;
      } finally {
        await rm(draft, { force: true });
      }
    },
  };
}
