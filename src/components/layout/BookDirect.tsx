import { Suspense } from "react";
import { MULTI, searchTarget } from "@/lib/site-mode";
import { siteMode } from "@/server/site-mode";
import { BookDirectLink } from "./BookDirectLink";

/** "Book direct", aimed once the listing is read (src/lib/site-mode.ts); until then, and if it fails, the search. */
export function BookDirect({ className }: { className?: string }) {
  return (
    <Suspense fallback={<BookDirectLink target={searchTarget(MULTI)} className={className} />}>
      <AimedBookDirect className={className} />
    </Suspense>
  );
}

async function AimedBookDirect({ className }: { className?: string }) {
  return <BookDirectLink target={searchTarget(await siteMode())} className={className} />;
}
