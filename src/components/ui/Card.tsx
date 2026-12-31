import type { ComponentProps } from "react";

export function Card({ className = "", ...props }: ComponentProps<"div">) {
  return <div className={`overflow-hidden rounded-xl border border-sand-200 bg-white ${className}`} {...props} />;
}
