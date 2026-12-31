import { searchTarget } from "@/lib/site-mode";
import { siteMode } from "@/server/site-mode";
import { BookDirectLink } from "./BookDirectLink";

/**
 * "Book direct", aimed by the listing (src/lib/site-mode.ts; the search if it fails). No Suspense boundary of its own:
 * one in the layout outlives a navigation, so a quick click hydrated it on the next page's path (React error #418).
 */
export async function BookDirect({ className }: { className?: string }) {
  return <BookDirectLink target={searchTarget(await siteMode())} className={className} />;
}
