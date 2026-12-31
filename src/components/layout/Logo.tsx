import Image from "next/image";
import { useLocale } from "next-intl";
import { localize } from "@/i18n/hotel";
import { sitePhotos } from "@/lib/site-photos";
import type { SitePhotos } from "@/lib/site-photos/manifest";

type Props = {
  /** The header shows the logo's wordmark, the footer the whole logo. */
  place: "header" | "footer";
  own?: SitePhotos["logo"];
};

// Server component. The owner's logo where this build has it (README, Photos), in its own colors on the page's warm
// white; asked for at the size it is drawn, and lazily, so the hero photo is always fetched first. Without it (a
// fresh clone, CI) the site's own mark: a thin sun over the sea and the name in the display face.
export function Logo({ place, own = sitePhotos.logo }: Props) {
  const locale = useLocale();
  if (own) {
    const logo = place === "header" ? own.wordmark : own.full;
    const header = place === "header";
    return (
      <Image
        src={logo.src}
        alt={localize(logo.alt, locale)}
        width={logo.width}
        height={logo.height}
        // The widest it is drawn: 2.25rem tall in the header from md up, 16rem wide in the footer.
        sizes={header ? `${Math.ceil((36 * logo.width) / logo.height)}px` : "256px"}
        data-logo={header ? "wordmark" : "full"}
        className={header ? "h-8 w-auto md:h-9" : "h-auto w-56 md:w-64"}
      />
    );
  }
  return (
    <span data-logo="mark" className="inline-flex items-center gap-2.5 text-ink-900" lang="en">
      <svg aria-hidden="true" viewBox="0 0 32 32" className="size-7 shrink-0">
        <circle cx="16" cy="16" r="14.75" fill="none" strokeWidth="1.25" className="stroke-lagoon-700" />
        <circle cx="20.5" cy="11.25" r="2.25" className="fill-lagoon-700" />
        <path
          d="M6.75 19.25c2.4-1.9 4.6-1.9 7 0s4.6 1.9 7 0 4.2-1.9 4.9-.4"
          fill="none"
          strokeWidth="1.25"
          strokeLinecap="round"
          className="stroke-lagoon-700"
        />
      </svg>
      <span className="font-display text-[0.95rem] leading-none tracking-[0.3em] uppercase">Araha Stay</span>
    </span>
  );
}
