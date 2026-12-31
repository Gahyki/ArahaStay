"use client";

import { ArrowRight } from "lucide-react";
import Image from "next/image";
import { type ReactNode, useState } from "react";
import type { SitePhoto } from "@/components/property/photo";
import { Link } from "@/i18n/navigation";

export type RoomTeaser = {
  id: string;
  /** The room's card on the building's page, e.g. "room-family-suite". */
  anchor: string;
  /** Its name, with its word breaks (Words). */
  name: ReactNode;
  /** "Top tier" on the building's top tier, else null. */
  top: string | null;
  sleeps: string;
  beds: string;
  href: string;
  photo: SitePhoto | null;
};

type Props = { rooms: RoomTeaser[]; see: string };

// Phones: each room under its own photo, the whole of it a link. From lg up, the rooms are a quiet list with one photo
// beside it: the room the pointer or the keyboard is on, which stays when they leave.
export function RoomShowcase({ rooms, see }: Props) {
  const [active, setActive] = useState(0);
  return (
    <ul className="relative flex flex-col gap-16 lg:min-h-[34rem] lg:gap-0 lg:border-t lg:border-sand-200 lg:pr-[calc(7/12*100%+1rem)]">
      {rooms.map((room, index) => {
        const on = index === active;
        return (
          <li
            key={room.id}
            onPointerEnter={() => setActive(index)}
            onFocus={() => setActive(index)}
            className="lg:flex lg:flex-1 lg:items-center lg:border-b lg:border-sand-200"
          >
            <article data-room-teaser={room.anchor} className="group relative lg:static lg:w-full">
              <div
                className={`relative aspect-[3/2] overflow-hidden rounded bg-sand-100 transition-opacity duration-700 ease-calm lg:absolute lg:inset-y-0 lg:right-0 lg:aspect-auto lg:w-[calc(7/12*100%-1rem)] ${on ? "lg:opacity-100" : "lg:opacity-0"}`}
              >
                {room.photo && (
                  <Image
                    src={room.photo.src}
                    alt={room.photo.alt}
                    fill
                    sizes="(min-width: 1152px) 640px, (min-width: 1024px) 56vw, 100vw"
                    placeholder={room.photo.blurDataURL ? "blur" : "empty"}
                    blurDataURL={room.photo.blurDataURL ?? undefined}
                    className={`object-cover transition-transform duration-[1600ms] ease-calm ${on ? "lg:scale-100" : "lg:scale-[1.03]"}`}
                  />
                )}
              </div>
              <div className="mt-5 flex gap-5 lg:relative lg:mt-0 lg:py-8">
                <span aria-hidden="true" className="pt-1.5 font-display text-sm text-ink-600">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div className="min-w-0 flex-1">
                  {room.top && <p className="eyebrow mb-1.5 text-lagoon-800">{room.top}</p>}
                  <h3
                    className={`font-display text-[1.625rem] leading-tight transition-colors duration-500 cjk:text-xl md:text-[1.875rem] md:cjk:text-[1.375rem] ${on ? "text-ink-900" : "lg:text-ink-600"}`}
                  >
                    <Link href={room.href} className="after:absolute after:inset-0 after:content-['']">
                      {room.name}
                    </Link>
                  </h3>
                  <p className="mt-2 text-sm text-ink-600">
                    {room.sleeps}
                    <span aria-hidden="true" className="px-2 text-sand-700/50">
                      ·
                    </span>
                    {room.beds}
                  </p>
                  <span
                    className={`mt-4 inline-flex items-center gap-2 text-sm text-lagoon-800 transition-opacity duration-500 group-hover:underline group-hover:underline-offset-4 ${on ? "" : "lg:opacity-0"}`}
                  >
                    {see}
                    <ArrowRight aria-hidden="true" className="size-3.5" strokeWidth={1.5} />
                  </span>
                </div>
              </div>
            </article>
          </li>
        );
      })}
    </ul>
  );
}
