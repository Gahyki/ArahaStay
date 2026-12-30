/**
 * A payment action's URL as a same-site path, or null when it would leave the site (another origin, or a scheme
 * such as javascript: or data:). Mocks only use same-site pages; real providers get an allowlist later.
 */
export function sameSiteUrl(raw: string, origin: string): string | null {
  let url: URL;
  try {
    url = new URL(raw, origin);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.origin !== new URL(origin).origin) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}
