import type { ComponentProps } from "react";

export function Card({ className = "", ...props }: ComponentProps<"div">) {
  return (
    <div
      className={`overflow-hidden rounded-2xl border border-sand-200 bg-white shadow-soft ${className}`}
      {...props}
    />
  );
}
