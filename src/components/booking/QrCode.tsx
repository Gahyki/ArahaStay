"use client";

import { RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";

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
export function QrCode(props: { data: string; label: string }) {
  // A new key mounts the code again, which loads the library again after its download failed.
  const [tries, setTries] = useState(0);
  return <Code key={tries} {...props} onRetry={() => setTries((count) => count + 1)} />;
}

function Code({ data, label, onRetry }: { data: string; label: string; onRetry: () => void }) {
  const t = useTranslations("booking.screens");
  const [modules, setModules] = useState<Modules | "failed" | null>(null);
  useEffect(() => {
    let live = true;
    encode(data).then(
      (encoded) => live && setModules(encoded),
      () => live && setModules("failed"),
    );
    return () => {
      live = false;
    };
  }, [data]);

  return (
    <div className="flex size-56 items-center justify-center rounded-2xl border border-sand-200 bg-white p-2">
      {modules === "failed" ? (
        <div role="alert" className="space-y-3 p-2 text-center text-sm text-ink-600" data-testid="qr-failed">
          <p>{t("qr.loadFailed")}</p>
          <Button variant="secondary" onClick={onRetry}>
            <RefreshCw aria-hidden="true" className="size-4" />
            {t("tryAgain")}
          </Button>
        </div>
      ) : (
        modules && (
          <svg
            role="img"
            aria-label={label}
            viewBox={`-4 -4 ${modules.size + 8} ${modules.size + 8}`}
            className="size-full"
            shapeRendering="crispEdges"
          >
            <path d={modules.path} className="fill-ink-900" />
          </svg>
        )
      )}
    </div>
  );
}
