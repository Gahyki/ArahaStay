import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import sharp from "sharp";
import { plan } from "./plan.ts";

// node scripts/photos/fixture.ts <new or empty folder>
// Stand-ins for the owner's originals: one flat-colored JPEG, as large as the owner's hero, for every file the plan
// names. CI imports them (npm run photos:import) to build and test the own-photo slots without the real photos.

const arg = process.argv[2];
if (!arg) {
  console.error("usage: node scripts/photos/fixture.ts <new or empty folder>");
  process.exit(2);
}
const out = resolve(arg);
if (existsSync(out) && readdirSync(out).length > 0) throw new Error(`${out} is not empty: refusing`);
mkdirSync(out, { recursive: true });

const files = Object.values(plan.photos).map(({ file }) => file);
for (const [index, file] of files.entries()) {
  const hue = Math.round((360 * index) / files.length);
  await sharp({ create: { width: 1700, height: 1000, channels: 3, background: `hsl(${hue}, 40%, 60%)` } })
    .jpeg()
    .toFile(join(out, file));
}
console.log(`${out}: ${files.length} stand-in photos`);
