const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** TheHotel's ids are lower-case UUIDs; anything else is never looked up. */
export function isId(value: unknown): value is string {
  return typeof value === "string" && ID.test(value);
}
