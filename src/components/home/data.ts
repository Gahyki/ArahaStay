import { isHotelError } from "@gahyki/thehotel";
import { getPropertyDetail, listProperties, listReviews } from "@gahyki/thehotel/search";
import { cache } from "react";
import { hotel } from "@/server/hotel";

// Server only. Each loader answers null when the database fails: that section is left out, and the hero
// and its search form, which need no database, stay usable.

// One listing per request, shared by the social proof, the stays and the location story.
const listing = cache(() => listProperties(hotel));

export function homeProperties() {
  return orNull("listProperties", listing);
}

const REVIEWS_PER_PROPERTY = 6;

/** Each property's best reviews (listReviews, order 'top'), with the property's name. */
export function topReviews() {
  return orNull("listReviews", async () => {
    const { properties } = await listing();
    const lists = await Promise.all(
      properties.map(async (property) =>
        (await listReviews(hotel, property.id, { order: "top", limit: REVIEWS_PER_PROPERTY })).map((review) => ({
          ...review,
          propertyName: property.name,
        })),
      ),
    );
    return lists.flat();
  });
}

/** Every listed property's detail without a stay: location and nearby places. */
export function propertyDetails() {
  return orNull("getPropertyDetail", async () => {
    const { properties } = await listing();
    return Promise.all(properties.map((property) => getPropertyDetail(hotel, { id: property.id })));
  });
}

async function orNull<T>(name: string, load: () => Promise<T>): Promise<T | null> {
  try {
    return await load();
  } catch (error) {
    // The code or error name only, as in src/server/jobs.ts.
    const code = isHotelError(error) ? error.code : error instanceof Error ? error.name : "unknown";
    console.error(`home ${name} failed: ${code}`);
    return null;
  }
}
