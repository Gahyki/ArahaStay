import { getPropertyDetail, listProperties, listReviews } from "@gahyki/thehotel/search";
import { cache } from "react";
import { hotel } from "@/server/hotel";

// Server only. One listing per request, shared by the social proof, the stays and the location story.
export const homeProperties = cache(() => listProperties(hotel));

const REVIEWS_PER_PROPERTY = 6;

/** Each property's best reviews (listReviews, order 'top'), with the property's name. */
export async function topReviews() {
  const { properties } = await homeProperties();
  const lists = await Promise.all(
    properties.map(async (property) =>
      (await listReviews(hotel, property.id, { order: "top", limit: REVIEWS_PER_PROPERTY })).map((review) => ({
        ...review,
        propertyName: property.name,
      })),
    ),
  );
  return lists.flat();
}

/** Every listed property's detail without a stay: location and nearby places. */
export async function propertyDetails() {
  const { properties } = await homeProperties();
  return Promise.all(properties.map((property) => getPropertyDetail(hotel, { id: property.id })));
}
