"use client";

import { MapPin } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { MountOptions } from "./leaflet-map";

type Props = Omit<MountOptions, "onTilesFailed"> & {
  label: string;
  tilesFailed: string;
};

// Leaflet and its CSS load only when the map comes near the screen. Until then, and if tiles never arrive,
// the list of places next to the map carries everything.
export function LazyMap({ label, tilesFailed, ...options }: Props) {
  const ref = useRef<HTMLElement>(null);
  const [state, setState] = useState<"waiting" | "ready" | "failed">("waiting");
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let unmount: (() => void) | undefined;
    let cancelled = false;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        import("./leaflet-map")
          .then(({ mountMap }) => {
            if (cancelled) return;
            unmount = mountMap(element, { ...latest.current, onTilesFailed: () => setState("failed") });
            setState((current) => (current === "waiting" ? "ready" : current));
          })
          .catch(() => setState("failed"));
      },
      { rootMargin: "200px" },
    );
    observer.observe(element);
    return () => {
      cancelled = true;
      observer.disconnect();
      unmount?.();
    };
  }, []);

  return (
    <div className="relative isolate min-h-72 overflow-hidden rounded bg-sand-100 md:min-h-96">
      {state === "waiting" && (
        <MapPin
          aria-hidden="true"
          className="absolute top-1/2 left-1/2 size-6 -translate-1/2 text-lagoon-700"
          strokeWidth={1.5}
        />
      )}
      <section ref={ref} aria-label={label} data-map-state={state} className="absolute inset-0 z-0" />
      {state === "failed" && (
        <p className="absolute inset-x-3 bottom-3 z-[1000] rounded bg-white px-3 py-2 text-sm text-ink-900 shadow-soft">
          {tilesFailed}
        </p>
      )}
    </div>
  );
}
