import { describe, expect, it } from "vitest";
import { roomType, text, tier } from "@/components/rooms/test-data";
import { photos } from "@/lib/photos";
import { galleryPhotos } from "./photo";
import { japaneseAddress, tierLadder } from "./property-view";

describe("address", () => {
  const address = {
    postalCode: "904-0116",
    prefecture: "沖縄県",
    municipality: "中頭郡北谷町",
    streetAddress: "北前0-3-12",
    building: null,
    romanized: "0-3-12 Kitamae, Chatan, Nakagami District, Okinawa 904-0116",
  };

  it("is written in Japanese order: postal code, then prefecture, municipality, street", () => {
    expect(japaneseAddress(address)).toEqual({ postalCode: "〒904-0116", place: "沖縄県中頭郡北谷町北前0-3-12" });
  });

  it("ends with the building when there is one", () => {
    expect(japaneseAddress({ ...address, building: "アラハハイツ201" }).place).toBe(
      "沖縄県中頭郡北谷町北前0-3-12 アラハハイツ201",
    );
  });
});

describe("tier ladder", () => {
  it("keeps TheHotel's order, Double King on top, and labels only it as the top tier", () => {
    const doubleKing = roomType("double_king");
    const ladder = tierLadder(
      { tiers: [tier("double_king"), tier("suite"), tier("standard")], roomTypes: [doubleKing] },
      "en",
    );
    expect(ladder).toEqual([
      { code: "double_king", name: "Double King", top: true, href: `#room-${doubleKing.code}` },
      { code: "suite", name: "Family Suite", top: false, href: null },
      { code: "standard", name: "Standard Twin", top: false, href: null },
    ]);
  });

  it("names each tier in the guest's language", () => {
    expect(tierLadder({ tiers: [tier("double_king")], roomTypes: [] }, "ja")[0]?.name).toBe("ダブルキング");
  });
});

describe("gallery photos", () => {
  const photo = (src: string, alt = "A photo") => ({
    src,
    width: 1024,
    height: 683,
    alt: text(alt, `${alt}（日本語）`),
  });

  it("leads with the property's own photos, then each room's, each photo once", () => {
    const room = roomType("double_king", {
      photos: [photo("/photos/living-room-white.jpg"), photo("/photos/araha-beach.jpg")],
    });
    const list = galleryPhotos(
      { photos: [photo("/photos/araha-beach.jpg"), photo("/photos/family-cooking.jpg")], roomTypes: [room] },
      "en",
    );
    expect(list.map((item) => item.src)).toEqual([
      "/photos/araha-beach.jpg",
      "/photos/family-cooking.jpg",
      "/photos/living-room-white.jpg",
    ]);
  });

  it("finds each photo's blur placeholder in the site's manifest by src", () => {
    const [known, unknown] = galleryPhotos(
      { photos: [photo(photos.arahaBeach.src), photo("/photos/new.jpg")], roomTypes: [] },
      "ja",
    );
    expect(known).toEqual({
      src: photos.arahaBeach.src,
      width: 1024,
      height: 683,
      alt: "A photo（日本語）",
      blurDataURL: photos.arahaBeach.blurDataURL,
    });
    expect(unknown?.blurDataURL).toBeNull();
  });
});
