/**
 * A payment action's URL, absolute on the site's own origin, or null when it would leave the site (another origin,
 * or a scheme such as javascript: or data:). The checked URL itself is returned, never its path alone, which a
 * browser could read as another host ("//elsewhere/pay"). Mocks only use same-site pages; real providers get an
 * allowlist later.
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
  return url.href;
}
