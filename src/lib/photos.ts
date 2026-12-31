// Placeholder photos until the property's own photos replace them; see public/photos/ATTRIBUTION.md.
// Alt text lives in messages/<locale>/photos.json under the same key.
export type Photo = {
  src: string;
  width: number;
  height: number;
  blurDataURL: string;
  credit: { title?: string; creator: string; source: string; license: string; licenseUrl?: string };
};

const manifest = {
  arahaBeach: {
    src: "/photos/araha-beach.jpg",
    width: 2048,
    height: 1536,
    blurDataURL:
      "data:image/jpeg;base64,/9j/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCAAMABADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAABAX/xAAgEAACAQMEAwAAAAAAAAAAAAABAgMABBESISJhQVHh/8QAFAEBAAAAAAAAAAAAAAAAAAAAA//EABkRAQADAQEAAAAAAAAAAAAAAAEAAhEDBP/aAAwDAQACEQMRAD8ALYxorgrEZD60mq9xEbqBVksJiy+cEY+Vdhc4wNh1tRb+RtSx54kEnunt6LLsE4gZP//Z",
    credit: {
      title: "Araha Beach",
      creator: "Abasaa",
      source: "https://commons.wikimedia.org/wiki/File:Araha_Beach.JPG",
      license: "Public domain",
    },
  },
  miyakoIslandBeach: {
    src: "/photos/miyako-island-beach.jpg",
    width: 2400,
    height: 1800,
    blurDataURL:
      "data:image/jpeg;base64,/9j/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCAAMABADASIAAhEBAxEB/8QAFwAAAwEAAAAAAAAAAAAAAAAAAAMFBv/EAB4QAAIBBAMBAAAAAAAAAAAAAAECAwAEESEFE3GB/8QAFQEBAQAAAAAAAAAAAAAAAAAABAX/xAAZEQADAQEBAAAAAAAAAAAAAAABAiEAAxH/2gAMAwEAAhEDEQA/ABeZmJGSnxBVIO91EGtLyFHxtJot59FZeLQ8pvfJGVKsQc0pj6JNJXqQ9o3/2Q==",
    credit: {
      title: "Beach in Miyako Island, Okinawa",
      creator: "Kazuto (Webの相談所)",
      source: "https://wordpress.org/photos/photo/6716411cda/",
      license: "CC0 1.0",
      licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    },
  },
  chatanSeawall: {
    src: "/photos/chatan-seawall.jpg",
    width: 2400,
    height: 1349,
    blurDataURL:
      "data:image/jpeg;base64,/9j/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCAAJABADASIAAhEBAxEB/8QAFgABAQEAAAAAAAAAAAAAAAAABAIG/8QAIBAAAgIBAwUAAAAAAAAAAAAAAQIAAxEFBiExMlFhgf/EABQBAQAAAAAAAAAAAAAAAAAAAAP/xAAZEQEAAgMAAAAAAAAAAAAAAAABACECERL/2gAMAwEAAhEDEQA/AFU7mtHAqdh7cZlXa+tpwllefDAiZ9O5fsJd1MTI5shjumf/2Q==",
    credit: {
      title: "Chatan beach, Naha, Japan; April 2012",
      creator: "Nelo Hotsuma",
      source: "https://commons.wikimedia.org/wiki/File:Chatan_beach,_Naha,_Japan;_April_2012.jpg",
      license: "CC BY 2.0",
      licenseUrl: "https://creativecommons.org/licenses/by/2.0/",
    },
  },
  okinawaReefSunset: {
    src: "/photos/okinawa-reef-sunset.jpg",
    width: 1024,
    height: 768,
    blurDataURL:
      "data:image/jpeg;base64,/9j/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCAAMABADASIAAhEBAxEB/8QAFgABAQEAAAAAAAAAAAAAAAAABAMG/8QAIBAAAgEEAQUAAAAAAAAAAAAAAQIDAAURIRIEBjFBgf/EABQBAQAAAAAAAAAAAAAAAAAAAAP/xAAXEQADAQAAAAAAAAAAAAAAAAAAEiEx/9oADAMBAAIRAxEAPwC9u7htqzxiRmULrYwPtLuN/tkAKKRwbxhcg1henRYsyKo5AaJ3igSuSeXuiS6I5//Z",
    credit: {
      title: "Sunset in Okinawa",
      creator: "David Pursehouse",
      source: "https://www.flickr.com/photos/mdid/461852237/",
      license: "CC BY 2.0",
      licenseUrl: "https://creativecommons.org/licenses/by/2.0/",
    },
  },
  familyCooking: {
    src: "/photos/family-cooking.jpg",
    width: 1024,
    height: 683,
    blurDataURL:
      "data:image/jpeg;base64,/9j/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCAALABADASIAAhEBAxEB/8QAFgABAQEAAAAAAAAAAAAAAAAAAwEF/8QAJBAAAgEEAQIHAAAAAAAAAAAAAQIDAAQFERIhMRQiMkFxkfH/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFREBAQAAAAAAAAAAAAAAAAAAAAH/2gAMAwEAAhEDEQA/AFbNwPDEktvwYkExspO113G9dd9KltlZ2u7ZLS3j8NJMsT6T0g/H5QYyCK8yipcoJVFqjAN7HkRv6rRySJj8haizRYeUZ3wAG/MO9CP/2Q==",
    credit: {
      title: "Family cooking dinner together in modern kitchen",
      creator: "CDA",
      source: "https://www.flickr.com/photos/148434301@N05/33527724046/",
      license: "CC BY 2.0",
      licenseUrl: "https://creativecommons.org/licenses/by/2.0/",
    },
  },
  familyBreakfast: {
    src: "/photos/family-breakfast.jpg",
    width: 800,
    height: 534,
    blurDataURL:
      "data:image/jpeg;base64,/9j/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCAALABADASIAAhEBAxEB/8QAFgABAQEAAAAAAAAAAAAAAAAAAwQG/8QAIRAAAgICAgEFAAAAAAAAAAAAAQIDEQQSAAUiISRBUWH/xAAUAQEAAAAAAAAAAAAAAAAAAAAC/8QAFhEAAwAAAAAAAAAAAAAAAAAAABES/9oADAMBAAIRAxEAPwBUlSGVIciOSbHCXonmLFEED8I4OZklsYyNEdNyjXIN/u6rlUagSlhYbW7vme7X2/bpJD4PJExYj59eGaG0f//Z",
    credit: {
      title: "Family In Kitchen Making Morning Breakfast Together",
      creator: "Kurman Communications LLC",
      source: "https://www.flickr.com/photos/kurmanphotos/50544400988/",
      license: "CC BY 2.0",
      licenseUrl: "https://creativecommons.org/licenses/by/2.0/",
    },
  },
  balconyFriendsDusk: {
    src: "/photos/balcony-friends-dusk.jpg",
    width: 1023,
    height: 685,
    blurDataURL:
      "data:image/jpeg;base64,/9j/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCAALABADASIAAhEBAxEB/8QAFgABAQEAAAAAAAAAAAAAAAAABQIG/8QAIBAAAgIBBQADAAAAAAAAAAAAAQIDEQAEBSEiURNxgf/EABUBAQEAAAAAAAAAAAAAAAAAAAEE/8QAGREAAwADAAAAAAAAAAAAAAAAAAECAxFB/9oADAMBAAIRAxEAPwAJW20AWsjhpQFN11FWaHvmIPum3SaOCGfTRwTxTI1KnWrskH69zON1kSuOhyJ2KCF1NN8Y5/cItsqyRKW+n//Z",
    credit: {
      title: "Balcony Friends",
      creator: "Mike Seyfang",
      source: "https://www.flickr.com/photos/mikeblogs/4283813340/",
      license: "CC BY 2.0",
      licenseUrl: "https://creativecommons.org/licenses/by/2.0/",
    },
  },
  terraceFriendsSunset: {
    src: "/photos/terrace-friends-sunset.jpg",
    width: 1024,
    height: 628,
    blurDataURL:
      "data:image/jpeg;base64,/9j/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCAAKABADASIAAhEBAxEB/8QAFwAAAwEAAAAAAAAAAAAAAAAAAgQFBv/EAB0QAAEFAQADAAAAAAAAAAAAAAEAAgMEEQUSISL/xAAUAQEAAAAAAAAAAAAAAAAAAAAE/8QAGBEAAgMAAAAAAAAAAAAAAAAAAAECETH/2gAMAwEAAhEDEQA/AItWDm+OyWg0AafkpuarwpKzXxX3B2aQ6MrLsKN/rMR3B3opTVYf/9k=",
    credit: {
      title: "Sunset with Friends",
      creator: "Heath Cajandig",
      source: "https://www.flickr.com/photos/96228372@N06/27403484686/",
      license: "CC BY 2.0",
      licenseUrl: "https://creativecommons.org/licenses/by/2.0/",
    },
  },
  beachStrollSunset: {
    src: "/photos/beach-stroll-sunset.jpg",
    width: 2400,
    height: 1800,
    blurDataURL:
      "data:image/jpeg;base64,/9j/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCAAMABADASIAAhEBAxEB/8QAFgABAQEAAAAAAAAAAAAAAAAAAwIG/8QAIRAAAgIBAgcAAAAAAAAAAAAAAQIAAwUEIRESFEFSYZH/xAAUAQEAAAAAAAAAAAAAAAAAAAAC/8QAGBEAAgMAAAAAAAAAAAAAAAAAAAIREjH/2gAMAwEAAhEDEQA/AF0XQ2sqtcF49yDDyFuPocoLgSPUxXO3k32Sd9zBVp0dljD/2Q==",
    credit: {
      creator: "Diana Brenes",
      source: "https://wordpress.org/photos/photo/4586b0e56f/",
      license: "CC0 1.0",
      licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    },
  },
  balconySeaViewSunset: {
    src: "/photos/balcony-sea-view-sunset.jpg",
    width: 1600,
    height: 1600,
    blurDataURL:
      "data:image/jpeg;base64,/9j/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCAAQABADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAABAb/xAAiEAACAQMCBwAAAAAAAAAAAAABAgQABREDEhQxMkFRYaH/xAAUAQEAAAAAAAAAAAAAAAAAAAAC/8QAGBEAAgMAAAAAAAAAAAAAAAAAAAECETH/2gAMAwEAAhEDEQA/AH2Pho1s0skB3AZj5p7SYxGNwqNt8kLHTLHl2NKacV6HV/TDH0UGpXo041h//9k=",
    credit: {
      creator: "dumanag",
      source: "https://wordpress.org/photos/photo/2116a6829a/",
      license: "CC0 1.0",
      licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    },
  },
  livingRoomTeal: {
    src: "/photos/living-room-teal.jpg",
    width: 1023,
    height: 682,
    blurDataURL:
      "data:image/jpeg;base64,/9j/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCAALABADASIAAhEBAxEB/8QAFgABAQEAAAAAAAAAAAAAAAAABQIG/8QAIhAAAwACAQIHAAAAAAAAAAAAAQIDABETBCEFEhQiMVFS/8QAFAEBAAAAAAAAAAAAAAAAAAAAAv/EABcRAAMBAAAAAAAAAAAAAAAAAAAREiH/2gAMAwEAAhEDEQA/AGx45xWdKzIkvcVbShl/QGIeqjXXHdWJOhr7zPdL08qvzVTz0mntZiSRlITWbVoSzzUlTv476wZLFtI//9k=",
    credit: {
      title: "Living Room - Condo Apartment Flat Condominium Bright Modern Stylish Luxury (15)",
      creator: "Condos CCSCA",
      source: "https://www.flickr.com/photos/148720310@N05/25772918227/",
      license: "CC BY 2.0",
      licenseUrl: "https://creativecommons.org/licenses/by/2.0/",
    },
  },
  livingRoomWhite: {
    src: "/photos/living-room-white.jpg",
    width: 1024,
    height: 683,
    blurDataURL:
      "data:image/jpeg;base64,/9j/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCAALABADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAABAX/xAAhEAACAgEEAgMAAAAAAAAAAAABAgMRAAQFEiEjQTFRYv/EABQBAQAAAAAAAAAAAAAAAAAAAAT/xAAXEQEBAQEAAAAAAAAAAAAAAAABAAJR/9oADAMBAAIRAxEAPwBsTx1HE0BQ0LZmAA6uqOB18giZVkhKKWUEsQRRPr7yhMizbjpVkUMDyBv3gN88m3W/fAuq/kD4rD5SUj2//9k=",
    credit: {
      title: "spacious-living-room-white-sofas",
      creator: "Hugh Williams",
      source: "https://www.flickr.com/photos/200871378@N03/53842829537/",
      license: "CC BY 2.0",
      licenseUrl: "https://creativecommons.org/licenses/by/2.0/",
    },
  },
} satisfies Record<string, Photo>;

export type PhotoId = keyof typeof manifest;
export const photos: Record<PhotoId, Photo> = manifest;
