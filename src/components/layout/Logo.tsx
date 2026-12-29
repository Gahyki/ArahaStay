export function Logo() {
  return (
    <span className="inline-flex items-center gap-2 text-xl font-semibold tracking-tight text-ink-900" lang="en">
      <svg aria-hidden="true" viewBox="0 0 32 32" className="size-8">
        <circle cx="16" cy="16" r="15" className="fill-lagoon-100" />
        <circle cx="21" cy="11" r="3.25" className="fill-sand-200" />
        <path
          d="M5 19c3-2.5 5.5-2.5 8.5 0s5.5 2.5 8.5 0 4.5-2.5 5 0"
          fill="none"
          strokeWidth="2.25"
          strokeLinecap="round"
          className="stroke-lagoon-700"
        />
      </svg>
      Araha Stay
    </span>
  );
}
