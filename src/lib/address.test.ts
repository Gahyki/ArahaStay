import { describe, expect, it } from "vitest";
import { formatPropertyAddress, japaneseAddress } from "./address";

const address = {
  countryCode: "JP",
  postalCode: "904-0116",
  administrativeArea: "沖縄県",
  locality: "中頭郡北谷町",
  addressLine1: "北前0-3-12",
  addressLine2: null,
};

describe("Japanese address", () => {
  it("is written in Japanese order: postal code, then prefecture, municipality, street", () => {
    expect(japaneseAddress(address)).toEqual({ postalCode: "〒904-0116", place: "沖縄県中頭郡北谷町北前0-3-12" });
  });

  it("ends with the building when there is one", () => {
    expect(japaneseAddress({ ...address, addressLine2: "アラハハイツ201" }).place).toBe(
      "沖縄県中頭郡北谷町北前0-3-12 アラハハイツ201",
    );
  });

  it("leaves out a postal code it does not have", () => {
    expect(japaneseAddress({ ...address, postalCode: null }).postalCode).toBeNull();
  });
});

describe("the address on one line, for emails", () => {
  it("writes a Japanese address as Japan does, in every language", () => {
    expect(formatPropertyAddress(address, "en")).toBe("〒904-0116 沖縄県中頭郡北谷町北前0-3-12");
    expect(formatPropertyAddress({ ...address, postalCode: null }, "ja")).toBe("沖縄県中頭郡北谷町北前0-3-12");
  });

  it("writes another country's in TheHotel's neutral order", () => {
    const elsewhere = {
      countryCode: "US",
      postalCode: "96815",
      administrativeArea: "HI",
      locality: "Honolulu",
      addressLine1: "1 Example Road",
      addressLine2: null,
    };
    expect(formatPropertyAddress(elsewhere, "en")).toBe("1 Example Road, Honolulu, HI, 96815");
  });
});
