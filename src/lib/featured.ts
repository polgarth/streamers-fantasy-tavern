// Featured streamers (yearly plan; the database decides who: profiles.featured,
// drizzle/migrations/0031_featured_streamers.sql). This file only orders them.

type Featurable = { id: string; is_live: boolean; featured?: boolean };

/** A small stable hash, so the order changes every hour but not on every page load. */
function hash(text: string) {
  let value = 2166136261;
  for (let index = 0; index < text.length; index++)
    value = Math.imul(value ^ text.charCodeAt(index), 16777619);
  // Mix the bits, so ids that differ only slightly still land far apart.
  value = Math.imul(value ^ (value >>> 16), 2246822507);
  value = Math.imul(value ^ (value >>> 13), 3266489909);
  return (value ^ (value >>> 16)) >>> 0;
}

/** Live streamers first; the rest in an order that changes every hour, so everyone gets a turn at the top. */
export function featuredOrder<T extends Featurable>(profiles: T[], now = new Date()) {
  const hour = Math.floor(now.getTime() / 3600000);
  return [...profiles].sort(
    (a, b) =>
      Number(b.is_live) - Number(a.is_live) || hash(`${a.id}:${hour}`) - hash(`${b.id}:${hour}`),
  );
}

/** Featured streamers first, keeping the order otherwise (for live lists). */
export function featuredFirst<T extends Featurable>(profiles: T[]) {
  return [...profiles].sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
}
