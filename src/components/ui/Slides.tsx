"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";

type Props = {
  /** The list's name, e.g. "What guests say". */
  label: string;
  /** The arrows' names, e.g. "Previous review". */
  previous: string;
  next: string;
  /** Server-rendered slides, in order. */
  items: { id: string; node: ReactNode }[];
};

const two = (n: number) => String(n).padStart(2, "0");

// One at a time (the home page's quotes and neighborhood photos): a row that snaps to each slide (swipe on phones) and
// arrows that step through it, with no autoplay. Every slide stays in the page and in reading order, so screen readers
// and the find bar reach all of them.
export function Slides({ label, previous, next, items }: Props) {
  const track = useRef<HTMLUListElement>(null);
  const [shown, setShown] = useState(0);
  const go = (step: number) => {
    const row = track.current;
    if (!row) return;
    const to = (shown + step + items.length) % items.length;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    row.scrollTo({ left: to * row.clientWidth, behavior: calm ? "auto" : "smooth" });
  };
  const onScroll = () => {
    const row = track.current;
    if (row && row.clientWidth > 0) setShown(Math.round(row.scrollLeft / row.clientWidth));
  };
  const arrow =
    "inline-flex size-11 items-center justify-center rounded-full text-lagoon-800 transition-colors hover:bg-sand-100";
  return (
    <div>
      <ul
        ref={track}
        aria-label={label}
        onScroll={onScroll}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the row scrolls; a keyboard reaches it even when no slide has a control
        tabIndex={0}
        className="scroller relative flex snap-x snap-mandatory overflow-x-auto"
      >
        {items.map((item) => (
          <li key={item.id} className="w-full shrink-0 snap-center px-1">
            {item.node}
          </li>
        ))}
      </ul>
      {items.length > 1 && (
        <div className="mt-8 flex items-center justify-center gap-5">
          <button type="button" onClick={() => go(-1)} aria-label={previous} className={arrow}>
            <ArrowLeft aria-hidden="true" className="size-4" strokeWidth={1.5} />
          </button>
          <p aria-hidden="true" className="min-w-16 text-center font-display text-sm tracking-[0.2em] text-ink-600">
            {two(shown + 1)} / {two(items.length)}
          </p>
          <button type="button" onClick={() => go(1)} aria-label={next} className={arrow}>
            <ArrowRight aria-hidden="true" className="size-4" strokeWidth={1.5} />
          </button>
        </div>
      )}
    </div>
  );
}
