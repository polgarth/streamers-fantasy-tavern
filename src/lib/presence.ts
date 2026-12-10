// Live "who is on the site" counts, built from Supabase Realtime Presence.
// Every visitor joins one channel keyed by an anonymous per-browser id, so
// several open tabs count as one person. Nothing identifying is shared:
// only whether the visitor is signed in and which page they are on.

export const presenceChannel = "site-presence";

export type PresenceMeta = { member: boolean; path: string };

export type PresenceSummary = {
  online: number;
  members: number;
  guests: number;
  pages: { path: string; count: number }[];
};

export const emptyPresence: PresenceSummary = { online: 0, members: 0, guests: 0, pages: [] };

export function summarizePresence(
  state: Record<string, PresenceMeta[]>,
  topPages = 5,
): PresenceSummary {
  let members = 0;
  let guests = 0;
  const pages = new Map<string, number>();
  for (const metas of Object.values(state)) {
    if (!metas.length) continue;
    if (metas.some((meta) => meta.member)) members += 1;
    else guests += 1;
    for (const path of new Set(metas.map((meta) => meta.path)))
      pages.set(path, (pages.get(path) ?? 0) + 1);
  }
  const sorted = [...pages.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, topPages)
    .map(([path, count]) => ({ path, count }));
  return { online: members + guests, members, guests, pages: sorted };
}
