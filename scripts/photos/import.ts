import { existsSync, lstatSync, realpathSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { SITE_PHOTOS_DIR } from "../../src/lib/site-photos/manifest.ts";
import { buildSitePhotos } from "./build.ts";
import { plan } from "./plan.ts";

// npm run photos:import -- <folder with the owner's original photos>
// Writes only public/photos/site/ in this clone (git ignores it), replacing what was there.

const root = realpathSync(fileURLToPath(new URL("../..", import.meta.url)));
const arg = process.argv[2];
if (!arg) {
  console.error("usage: npm run photos:import -- <folder with the original photos>");
  process.exit(2);
}
const originals = realpathSync(resolve(arg));
const out = join(root, SITE_PHOTOS_DIR);

// Every folder on the way to out is a real folder in this clone, never a link that leads out of it.
let at = root;
for (const part of SITE_PHOTOS_DIR.split("/")) {
  at = join(at, part);
  if (existsSync(at) && lstatSync(at).isSymbolicLink()) throw new Error(`${relative(root, at)} is a link: refusing`);
}
if (`${originals}${sep}`.startsWith(`${out}${sep}`)) throw new Error(`the originals are inside ${SITE_PHOTOS_DIR}`);

const manifest = await buildSitePhotos({ originals, out, plan });
console.log(
  `${SITE_PHOTOS_DIR}/: ${Object.keys(manifest.photos).length} photos and manifest.json. Rebuild to use them.`,
);
