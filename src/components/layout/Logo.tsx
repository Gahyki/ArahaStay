// A thin sun-over-the-sea ring and the name in the display face: the one brand mark, header and footer.
export function Logo() {
  return (
    <span className="inline-flex items-center gap-2.5 text-ink-900" lang="en">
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
