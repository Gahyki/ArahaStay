import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import sharp from "sharp";
import { plan } from "./plan.ts";

// node scripts/photos/fixture.ts <new or empty folder>
// Stand-ins for the owner's originals: one flat-colored JPEG, as large as the owner's hero, for every photo the plan
// names, and a navy PNG with a transparent top band, the logo's size, for its logo. CI imports them (npm run
// photos:import) to build and test the own-photo slots and the logo without the real ones.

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
if (plan.logo) {
  const [width, height] = [1885, 587];
  const band = { width, height: height - plan.logo.wordmark.top, channels: 4 as const, background: "#19355b" };
  await sharp({ create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: { create: band }, top: plan.logo.wordmark.top, left: 0 }])
    .png()
    .toFile(join(out, plan.logo.file));
}
console.log(`${out}: ${files.length} stand-in photos${plan.logo ? " and a logo" : ""}`);
