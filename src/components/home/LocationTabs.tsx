"use client";

import { type KeyboardEvent, type ReactNode, useRef, useState } from "react";

type Props = {
  label: string;
  tabs: { id: string; label: string }[];
  /** One panel per tab, in the same order (server-rendered). */
  panels: ReactNode[];
};

// Tabs per property. Hidden panels keep their markup, so each place list is in the page from the start.
export function LocationTabs({ label, tabs, panels }: Props) {
  const [selected, setSelected] = useState(0);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const select = (index: number, focus = false) => {
    const next = (index + tabs.length) % tabs.length;
    setSelected(next);
    if (focus) tabRefs.current[next]?.focus();
  };
  const onKey = (event: KeyboardEvent) => {
    const moves: Record<string, number> = {
      ArrowRight: 1,
      ArrowLeft: -1,
      Home: -selected,
      End: tabs.length - 1 - selected,
    };
    const move = moves[event.key];
    if (move === undefined) return;
    event.preventDefault();
    select(selected + move, true);
  };

  if (tabs.length === 1) return <div>{panels[0]}</div>;
  return (
    <div className="flex flex-col gap-5">
      <div
        role="tablist"
        aria-label={label}
        onKeyDown={onKey}
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0"
      >
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            ref={(element) => {
              tabRefs.current[index] = element;
            }}
            type="button"
            role="tab"
            id={`location-tab-${tab.id}`}
            aria-selected={index === selected}
            aria-controls={`location-panel-${tab.id}`}
            tabIndex={index === selected ? 0 : -1}
            onClick={() => select(index)}
            className={`min-h-11 shrink-0 rounded-full px-5 text-sm whitespace-nowrap transition-colors ${index === selected ? "bg-lagoon-700 text-white" : "border border-lagoon-700 text-lagoon-800 hover:bg-lagoon-50"}`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab, index) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`location-panel-${tab.id}`}
          aria-labelledby={`location-tab-${tab.id}`}
          hidden={index !== selected}
        >
          {panels[index]}
        </div>
      ))}
    </div>
  );
}
