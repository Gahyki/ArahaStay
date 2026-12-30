"use client";

import { useEffect, useState } from "react";

type Modules = { size: number; path: string };

// The QR library loads only when a code is shown, never on first paint.
async function encode(data: string): Promise<Modules> {
  const { default: qrcode } = await import("qrcode-generator");
  const qr = qrcode(0, "M");
  qr.addData(data);
  qr.make();
  const size = qr.getModuleCount();
  let path = "";
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) if (qr.isDark(row, col)) path += `M${col} ${row}h1v1h-1z`;
  }
  return { size, path };
}

/** A QR code drawn as SVG paths (no image URL, no inline markup), with a four-module quiet zone. */
export function QrCode({ data, label }: { data: string; label: string }) {
  const [modules, setModules] = useState<Modules | null>(null);
  useEffect(() => {
    let live = true;
    encode(data).then((encoded) => live && setModules(encoded));
    return () => {
      live = false;
    };
  }, [data]);

  return (
    <div className="size-56 rounded-2xl border border-sand-200 bg-white p-2">
      {modules && (
        <svg
          role="img"
          aria-label={label}
          viewBox={`-4 -4 ${modules.size + 8} ${modules.size + 8}`}
          className="size-full"
          shapeRendering="crispEdges"
        >
          <path d={modules.path} className="fill-ink-900" />
        </svg>
      )}
    </div>
  );
}
