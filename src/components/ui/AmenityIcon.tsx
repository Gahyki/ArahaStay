import {
  AirVent,
  ArrowUpDown,
  Baby,
  Bath,
  BedDouble,
  CookingPot,
  CupSoda,
  Headset,
  KeyRound,
  type LucideIcon,
  MapPin,
  ShoppingCart,
  Sofa,
  Sparkles,
  SquareParking,
  Sun,
  Sunset,
  Tv,
  Users,
  WashingMachine,
  Waves,
  Wifi,
} from "lucide-react";

export const amenityIcons = {
  kitchen: CookingPot,
  washerDryer: WashingMachine,
  balcony: Sunset,
  parking: SquareParking,
  wifi: Wifi,
  kingBed: BedDouble,
  livingRoom: Sofa,
  bath: Bath,
  airConditioning: AirVent,
  tv: Tv,
  toiletries: Sparkles,
  elevator: ArrowUpDown,
  rooftopTerrace: Sun,
  selfCheckIn: KeyRound,
  welcomeDrinks: CupSoda,
  babyChair: Baby,
  guests: Users,
  beach: Waves,
  supermarket: ShoppingCart,
  location: MapPin,
  languageSupport: Headset,
} satisfies Record<string, LucideIcon>;

export type Amenity = keyof typeof amenityIcons;

// Decorative: always render the amenity's name next to it.
export function AmenityIcon({ name, className = "size-6" }: { name: Amenity; className?: string }) {
  const Icon = amenityIcons[name];
  return (
    <Icon aria-hidden="true" focusable="false" className={`shrink-0 text-lagoon-700 ${className}`} strokeWidth={1.75} />
  );
}
