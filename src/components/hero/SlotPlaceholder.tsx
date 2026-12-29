const rows = ["first", "second", "third"];

// Stand-in for a slot a section fills (date picker, social proof). Shows no words, so nothing to translate.
export function SlotPlaceholder({ lines = 1 }: { lines?: 1 | 2 | 3 }) {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2">
      {rows.slice(0, lines).map((row) => (
        <div key={row} className="h-11 animate-pulse rounded-2xl bg-sand-100" />
      ))}
    </div>
  );
}
