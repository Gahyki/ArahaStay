import { Check } from "lucide-react";
import { type Amenity, AmenityIcon, amenityIcons } from "@/components/ui/AmenityIcon";

function isAmenityIcon(icon: string): icon is Amenity {
  return Object.hasOwn(amenityIcons, icon);
}

// Decorative, like AmenityIcon: an icon TheHotel stores that the site has no drawing for gets a plain check.
export function AmenityGlyph({ icon, className = "size-6" }: { icon: string; className?: string }) {
  return isAmenityIcon(icon) ? (
    <AmenityIcon name={icon} className={className} />
  ) : (
    <Check
      aria-hidden="true"
      focusable="false"
      className={`shrink-0 text-lagoon-700 ${className}`}
      strokeWidth={1.75}
    />
  );
}

export function AmenityList({ amenities }: { amenities: { code: string; icon: string; name: string }[] }) {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
      {amenities.map((amenity) => (
        <li key={amenity.code} data-amenity={amenity.code} className="flex items-center gap-3 text-ink-900">
          <AmenityGlyph icon={amenity.icon} />
          <span>{amenity.name}</span>
        </li>
      ))}
    </ul>
  );
}
