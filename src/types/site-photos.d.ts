// next.config.ts resolves this at build time: public/photos/site/manifest.json when the clone has it, else
// src/lib/site-photos/none.json. src/lib/site-photos reads it.
declare module "site-photos-manifest" {
  const manifest: unknown;
  export default manifest;
}
