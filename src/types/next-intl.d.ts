import type { Locale } from "@/i18n/routing";
import type admin from "../../messages/en/admin.json";
import type booking from "../../messages/en/booking.json";
import type common from "../../messages/en/common.json";
import type home from "../../messages/en/home.json";
import type photos from "../../messages/en/photos.json";
import type search from "../../messages/en/search.json";
import type stays from "../../messages/en/stays.json";

// English is the source of truth for message keys; every area file is typed from it.
declare module "next-intl" {
  interface AppConfig {
    Locale: Locale;
    Messages: {
      common: typeof common;
      photos: typeof photos;
      home: typeof home;
      search: typeof search;
      stays: typeof stays;
      booking: typeof booking;
      admin: typeof admin;
    };
  }
}
