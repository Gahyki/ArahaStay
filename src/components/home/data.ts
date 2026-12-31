import { getPropertyDetail, listReviews } from "@gahyki/thehotel/search";
import { cache } from "react";
import { errorCodeOf } from "@/server/error-log";
import { hotel } from "@/server/hotel";
import { listing } from "@/server/site-mode";

// Server only. Each loader answers null when the database fails: that section is left out, and the hero
// and its search form, which need no database, stay usable.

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

// TheHotel's most per call: "Read all reviews" lists them all until a building has more.
const ALL_REVIEWS = 100;

/** Every listed property's reviews, newest first, each with its property's name. */
export function allReviews() {
  return orNull("listReviews", async () => {
    const { properties } = await listing();
    const lists = await Promise.all(
      properties.map(async (property) =>
        (await listReviews(hotel, property.id, { order: "newest", limit: ALL_REVIEWS })).map((review) => ({
          ...review,
          propertyName: property.name,
        })),
      ),
    );
    return lists.flat().sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime());
  });
}

/** Every listed property's detail without a stay (location, nearby places, rooms), once per request. */
export const propertyDetails = cache(() =>
  orNull("getPropertyDetail", async () => {
    const { properties } = await listing();
    return Promise.all(properties.map((property) => getPropertyDetail(hotel, { id: property.id })));
  }),
);

async function orNull<T>(name: string, load: () => Promise<T>): Promise<T | null> {
  try {
    return await load();
  } catch (error) {
    console.error(`home ${name} failed: ${errorCodeOf(error)}`);
    return null;
  }
}
